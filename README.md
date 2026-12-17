# Carton Count.

buatkan saya aplikasi mobile berdasarkan dokumen .md yang saya berikan, untuk referensi design bisa mengikuti dari gambar yang saya kasih, dan untuk komponen bisa pakai dari referensi ui yang saya kasih : https://uiarc.dev/

This project was built with [Lovable](https://lovable.dev).

## Barcode scanning

Choose an area and conveyor, then start a scan. The camera captures all detected barcodes in each frame using the browser's BarcodeDetector API. Camera decoding requires a supported browser and HTTPS (or localhost); the app explains when camera access or decoding is unavailable. Manual barcode input and read-event/duplicate/invalid diagnostic counters are not shown in the interface. During an active scan, Add dummy data inserts one clearly labelled sample carton per click with a unique DUMMY code. Dummy tags follow the same per-tag assignment requirements and retain their dummy label in saved details.

Each carton must have a unique barcode. Repeated reads of the same code count once within a session; product barcodes shared by multiple cartons cannot identify individual cartons.

Each scanned barcode appears immediately in Scanned cartons. The operator can open Assign details for one tag while scanning and then continue scanning, or collect multiple tags first and complete their details individually. Each tag has its own SKU and production line; assignments never overwrite another tag. Opening a tag form pauses camera capture until it closes. After Stop scan, any incomplete tags are presented one at a time and all tags must be complete before Save is enabled. Incorrect tags can be removed during scanning/review or from the assignment modal after confirmation. Recent scans is removed. Completed transactions appear in read-only History and the last saved scan remains visible as Last transaction scanned. Checkbox selection and assignment after saving are unavailable.

Each barcode detail shows No. Mat SAP, Description, No. SKU SAP, Recipient Name, Lot. No, Batch Vendor, Quantity Used, and Quantity Scan. The assignment modal contains only SAP SKU and production line. Existing barcode metadata is preserved when scan details are applied. Quantity Scan is recorded automatically as one per unique carton barcode. Quantity Used remains pending until machine output is supplied; `applyMachineOutput` is the adapter boundary for matching machine quantities to carton barcodes. The machine endpoint, transport, and quantity units are not configured yet.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c5e117ec-bc12-4852-ab4a-6f3c9e828336).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
