import sounddevice as sd

print("=" * 70)
print("AUDIO DEVICES")
print("=" * 70)

devices = sd.query_devices()

for i, device in enumerate(devices):
    if device["max_input_channels"] > 0:
        print(
            f"[{i}] {device['name']} | "
            f"inputs={device['max_input_channels']} | "
            f"default_sr={device['default_samplerate']}"
        )
