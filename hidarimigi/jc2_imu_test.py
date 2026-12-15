# -*- coding: utf-8 -*-
"""Joy-Con 2 の動きセンサー(加速度・ジャイロ)を PC で読めるかの試験。rev1 2026-12-13
シンクロ待ちの Joy-Con 2 を1本つなぎ、25秒間、数値を記録する。
画面: 0.25秒ごとに要約。記録: jc2_imu_log.csv(全部の数値)
"""
import asyncio
import csv
import math
import os
import sys
import time

from bleak import BleakClient, BleakScanner

NINTENDO = 0x0553
PIDS = {0x2066: "R", 0x2067: "L"}
COMMAND = "649d4ac9-8eb7-4e6c-af44-1ea54fe5f005"
RESPONSE = "c765a961-d9d8-4d36-a20a-5315b111836a"
SERVICE = "ab7de9be-89fe-49ad-828f-118f09df7fd0"
COMMON_IN = "ab7de9be-89fe-49ad-828f-118f09df7fd2"
SIDE_IN = {"L": "cc1bbbb5-7354-4d32-a716-a81cb241a32a", "R": "d5a9e01e-2ffc-4cca-b20c-8b67142bf442"}
SECONDS = 25
WANT = sys.argv[1] if len(sys.argv) > 1 else ""  # "L" か "R" で片方だけ
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jc2_imu_log.csv")

T0 = time.time()


def log(msg):
    print("[%5.1f秒] %s" % (time.time() - T0, msg), flush=True)


def s16(b, i):
    return int.from_bytes(b[i:i + 2], "little", signed=True)


async def main():
    log("Joy-Con 2 を探しています。シンクロボタンをランプが流れるまで長押ししてください(3分まで)")
    found = asyncio.get_running_loop().create_future()
    seen = set()

    def cb(dev, adv):
        md = adv.manufacturer_data.get(NINTENDO)
        if md is None or found.done() or len(md) < 16:
            return
        pid = int.from_bytes(md[5:7], "little")
        key = (dev.address, bytes(md[10:16]))
        if pid not in PIDS or key in seen:
            return
        seen.add(key)
        if any(md[10:16]):
            log("本体とだけつながる合図です。シンクロボタンを長押ししてください")
            return
        if WANT and PIDS[pid] != WANT:
            log("%s(%s)を見つけましたが、今回は%sだけ使います" % (PIDS[pid], dev.address, WANT))
            return
        found.set_result((dev, PIDS[pid]))

    async with BleakScanner(cb):
        try:
            dev, side = await asyncio.wait_for(found, 180)
        except asyncio.TimeoutError:
            log("見つかりませんでした。")
            return 2

    log("見つけました(%s %s)。つなぎます" % (side, dev.address))
    client = BleakClient(dev, timeout=20, services=[SERVICE], winrt={"use_cached_services": False})
    for k in range(3):
        try:
            await client.connect()
            break
        except Exception as e:
            log("つなげませんでした(%d回目: %s %s)" % (k + 1, type(e).__name__, e))
            await asyncio.sleep(2)
    else:
        log("3回つなげませんでした。Joy-Con 2 を一度 Switch 2 本体に取り付けて外し、10秒待ってから試してください")
        return 3
    log("Joy-Con 2(%s)につながりました" % side)
    try:
        from bleak.backends.winrt.client import BleakClientWinRT
        from winrt.windows.devices.bluetooth import BluetoothLEPreferredConnectionParameters
        if isinstance(client._backend, BleakClientWinRT):
            client._backend._requester.request_preferred_connection_parameters(
                BluetoothLEPreferredConnectionParameters.throughput_optimized)
    except Exception as e:
        log("通信の間隔の依頼はできませんでした(%s)" % e)

    rows = []
    counts = {"common": 0, "side": 0}
    last = {"t": 0.0}

    def on_common(_, data):
        d = bytes(data)
        counts["common"] += 1
        if len(d) < 0x3C:
            return
        ax, ay, az = s16(d, 0x30), s16(d, 0x32), s16(d, 0x34)
        gx, gy, gz = s16(d, 0x36), s16(d, 0x38), s16(d, 0x3A)
        now = time.time() - T0
        rows.append([round(now, 4), "common", ax, ay, az, gx, gy, gz, d.hex()])
        if now - last["t"] >= 0.25:
            last["t"] = now
            g = math.sqrt(ax * ax + ay * ay + az * az) / 4096
            log("加速度 %6d %6d %6d (大きさ %.2f g) / ジャイロ %6d %6d %6d" % (ax, ay, az, g, gx, gy, gz))

    def on_side(_, data):
        d = bytes(data)
        counts["side"] += 1
        rows.append([round(time.time() - T0, 4), "side", "", "", "", "", "", "", d.hex()])

    uuids = [c.uuid for s in client.services for c in s.characteristics]
    log("見つかった通り道: %d 本" % len(uuids))
    for k in range(3):
        if COMMAND in uuids:
            break
        log("一覧が欠けているので、つないだまま3秒待ってから読み直します(%d回目)" % (k + 1))
        await asyncio.sleep(3)
        await client.disconnect(); await asyncio.sleep(0.5)
        await client.connect()
        uuids = [c.uuid for s in client.services for c in s.characteristics]
        log("読み直し後: %d 本" % len(uuids))
    for u in uuids:
        log("  " + u)
    try:
        await client.start_notify(RESPONSE, lambda s, d: log("返事: " + bytes(d)[:8].hex(" ")))
    except Exception as e:
        log("返事の通知は開始できませんでした(%s)" % e)
    await client.start_notify(COMMON_IN, on_common)
    try:
        await client.start_notify(SIDE_IN[side], on_side)
    except Exception as e:
        log("片側用の通知は開始できませんでした(%s)" % e)
    # ボタン・スティック・動きセンサーを有効にする(0x07)
    await client.write_gatt_char(COMMAND, bytes([0x0C, 0x91, 0x01, 0x02, 0x00, 0x04, 0x00, 0x00, 0x07, 0, 0, 0]), response=False)
    await asyncio.sleep(0.5)
    await client.write_gatt_char(COMMAND, bytes([0x0C, 0x91, 0x01, 0x04, 0x00, 0x04, 0x00, 0x00, 0x07, 0, 0, 0]), response=False)
    await asyncio.sleep(0.3)
    await client.write_gatt_char(COMMAND, bytes([0x0A, 0x91, 0x01, 0x02, 0x00, 0x04, 0x00, 0x00, 0x03, 0, 0, 0]), response=False)
    log("カチカチが合図です。最初の5秒は机に置いて動かさず、そのあと剣のように何度か振ってください")
    await asyncio.sleep(SECONDS)

    await client.disconnect()
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["秒", "通知", "加速度X", "加速度Y", "加速度Z", "ジャイロX", "ジャイロY", "ジャイロZ", "生データ"])
        w.writerows(rows)
    log("届いた数: 共通 %d 回 / 片側 %d 回(%d秒)" % (counts["common"], counts["side"], SECONDS))
    log("記録しました: " + OUT)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except Exception as e:
        log("失敗: %s: %s" % (type(e).__name__, e))
        sys.exit(1)
