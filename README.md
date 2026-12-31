# A Real-Time Multilingual Subtitle Generation System

## 📌 Introduction

This project develops a **real-time multilingual subtitle generation system** that converts spoken audio into subtitles and translates them into another language.

## 🎯 Main Functions

- 🎙️ Capture audio from a microphone in real time
- 🗣️ Convert speech to text using **Automatic Speech Recognition (ASR)**
- 🌐 Translate the recognized text into another language
- 💬 Display subtitles in real time
- ⏱️ Support **streaming and low-latency processing**

## 🔄 Basic Pipeline

```text
Microphone
    ↓
Audio Streaming
    ↓
Voice Activity Detection (VAD)
    ↓
Language Identification (LID)
    ↓
Speech-to-Text (ASR)
    ↓
Machine Translation
    ↓
Real-Time Multilingual Subtitles
```

## 🚀 Goal

The goal is to build a system that can provide **fast, continuous, and multilingual subtitles** for spoken conversations or videos in real time.

## Local demo data

From `PBL6_BE`, apply any pending schema migrations and then seed the demo data:

```powershell
npm run db:run
npm run db:seed:demo
```

The seed is additive and safe to run again; it does not delete existing records. It creates 10 demo accounts (`demo.user01@example.test` through `demo.user10@example.test`) with Vietnamese display names, 50 subtitle sessions, varied conversation transcripts/translations, session metrics, pending exports, vocabulary entries, and audio/video job examples. Newly created demo accounts use `Demo12345!`; existing demo accounts keep their email and password while their display names are synchronized. Demo seeding is disabled when `NODE_ENV=production`.

The audio/video job examples contain metadata only. The seed does not create playable media files or submit jobs to the AI server.
