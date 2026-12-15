# -*- coding: utf-8 -*-
"""Joy-Con 2 を Python(bleak)から震わせられるかの試験。rev1 2026-12-13
シンクロボタンを押した Joy-Con 2 を1本見つけてつなぎ、
「カチカチ(プリセット)」→「ブッ×3(なめらか振動)」の順に震わせる。
"""
import asyncio
import sys
import time

from bleak import BleakClient, BleakScanner

NINTENDO = 0x0553
PIDS = {0x2066: "R", 0x2067: "L"}
COMMAND = "649d4ac9-8eb7-4e6c-af44-1ea54fe5f005"
RESPONSE = "c765a961-d9d8-4d36-a20a-5315b111836a"
VIB = {"L": "289326cb-a471-485d-a8f4-240c14f18241", "R": "fa19b0fb-cd1f-46a7-84a1-bbb09e00c149"}

T0 = time.time()


def log(msg):
    print("[%5.1f秒] %s" % (time.time() - T0, msg), flush=True)


def frame(amp):
    f, a = 0x0E1, int(amp) & 0x3FF
    v = f | (a << 10) | (f << 20) | (a << 30)
    return v.to_bytes(5, "little")


async def main():
    log("Joy-Con 2 を探しています。シンクロボタンを押してください(3分まで待ちます)")
    found = asyncio.get_running_loop().create_future()
    seen = set()

    def cb(dev, adv):
        md = adv.manufacturer_data.get(NINTENDO)
        if md is None or found.done():
            return
        pid = int.from_bytes(md[5:7], "little") if len(md) >= 7 else 0
        key = (dev.address, bytes(md[10:16]))
        if key in seen:
            return
        seen.add(key)
        log("任天堂の機器を発見: %s 製品番号=0x%04x データ=%s" % (dev.address, pid, md[:16].hex(" ")))
        if pid in PIDS:
            host = md[10:16] if len(md) >= 16 else b""
            if any(host):
                log("→ これは本体とだけつながる合図(シンクロ待ちではない)。シンクロボタンを長押ししてください")
                return
            found.set_result((dev, PIDS[pid]))

    async with BleakScanner(cb):
        try:
            dev, side = await asyncio.wait_for(found, 180)
        except asyncio.TimeoutError:
            log("見つかりませんでした。")
            return 2

    log("Joy-Con 2(%s)につなぎます…" % side)
    dropped = []
    client = BleakClient(dev, disconnected_callback=lambda c: dropped.append(time.time()))
    await client.connect()
    log("つながりました")
    try:
        from bleak.backends.winrt.client import BleakClientWinRT
        from winrt.windows.devices.bluetooth import BluetoothLEPreferredConnectionParameters
        be = client._backend
        if isinstance(be, BleakClientWinRT):
            be._requester.request_preferred_connection_parameters(
                BluetoothLEPreferredConnectionParameters.throughput_optimized)
            log("通信の間隔を短くするよう頼みました")
    except Exception as e:
        log("通信の間隔の依頼はできませんでした(%s)" % e)

    await client.start_notify(RESPONSE, lambda s, d: log("返事: " + bytes(d).hex(" ")))
    await asyncio.sleep(0.5)
    log("カチカチ(プリセット03)を送ります")
    await client.write_gatt_char(COMMAND, bytes([0x0A, 0x91, 0x01, 0x02, 0x00, 0x04, 0x00, 0x00, 0x03, 0, 0, 0]), response=False)
    await asyncio.sleep(1.5)

    log("なめらか振動を3回送ります")
    cnt = 0
    for _ in range(3):
        end = time.time() + 0.15
        while time.time() < end:
            fr = frame(0x1C0 * 0.8)
            await client.write_gatt_char(VIB[side], bytes([0x00, 0x50 | (cnt & 0x0F)]) + fr * 3, response=False)
            cnt += 1
            await asyncio.sleep(0.012)
        fr = frame(0)
        await client.write_gatt_char(VIB[side], bytes([0x00, 0x50 | (cnt & 0x0F)]) + fr * 3, response=False)
        cnt += 1
        await asyncio.sleep(0.6)

    log("切れた記録: %s" % ("なし" if not dropped else "あり"))
    await client.disconnect()
    log("おわり")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except Exception as e:
        log("失敗: %s: %s" % (type(e).__name__, e))
        sys.exit(1)
