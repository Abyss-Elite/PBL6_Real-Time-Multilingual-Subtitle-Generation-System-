import whisper

model = whisper.load_model("small")

result = model.transcribe("data/noisy/test_noisy_10db.wav")

print(result["text"])