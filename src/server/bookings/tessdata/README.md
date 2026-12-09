# Tesseract English model

`eng.traineddata` is the English LSTM model from the
[tesseract-ocr/tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) repository
(`eng.traineddata` on the `main` branch, 4,113,088 bytes,
SHA-256 `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2`).

It is licensed under the [Apache License 2.0](https://github.com/tesseract-ocr/tessdata_fast/blob/main/LICENSE),
copyright Google and the Tesseract contributors. It is kept here unmodified and uncompressed.

`src/server/bookings/ocr.ts` reads it from this folder (`langPath`, `gzip: false`) so OCR never downloads
anything at run time; `next.config.ts` traces it into the screenshot route's function.
