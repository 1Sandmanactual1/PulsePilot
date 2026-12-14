"""Fictional workout exports; no user data."""
import datetime
import io
import struct
import zipfile

APPLE = b'''<?xml version="1.0" encoding="UTF-8"?>
<HealthData>
 <Record type="HKQuantityTypeIdentifierHeartRate" value="123" sourceName="ignored-private-marker"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="25" durationUnit="min"
   totalDistance="1" totalDistanceUnit="mi" startDate="2026-12-05 23:30:00 -0600" endDate="2026-12-05 23:55:00 -0600"/>
</HealthData>'''

TCX = b'''<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
 <Activities><Activity Sport="Biking"><Id>2026-12-05T23:10:00-06:00</Id>
 <Lap StartTime="2026-12-05T23:10:00-06:00"><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>7200</DistanceMeters></Lap>
 </Activity></Activities>
</TrainingCenterDatabase>'''

def apple_zip():
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('apple_health_export/export.xml', APPLE)
        archive.writestr('apple_health_export/ignored.txt', 'ignored-private-marker')
    return out.getvalue()

def fit():
    start = (datetime.datetime(2026, 12, 6, 5, 15) - datetime.datetime(1989, 12, 31)).days * 86400 + 5 * 3600 + 15 * 60
    end = start + 900
    def rec(local, msg, items):
        info = b''.join(struct.pack('BBB', n, w, t) for n, w, t, _ in items)
        data = b''.join(v.to_bytes(w, 'little') for _, w, _, v in items)
        return struct.pack('<BBBHB', 64 | local, 0, 0, msg, len(items)) + info + bytes([local]) + data
    stream = rec(0, 0, [(0,1,0,4)])
    stream += rec(1, 18, [(5,1,0,1),(2,4,0x86,start),(253,4,0x86,end),(8,4,0x86,900000),(9,4,0x86,250000)])
    stream += rec(2, 34, [(253,4,0x86,end),(5,4,0x86,end-21600),(1,2,0x84,1),(0,4,0x86,900000),(2,1,0,0)])
    data = struct.pack('<BBHI4s', 12, 16, 100, len(stream), b'.FIT') + stream
    crc = 0
    for b in data:
        crc ^= b
        for _ in range(8):
            crc = (crc >> 1) ^ (0xa001 if crc & 1 else 0)
    return data + struct.pack('<H', crc)
