# Carton Count.

buatkan saya aplikasi mobile berdasarkan dokumen .md yang saya berikan, untuk referensi design bisa mengikuti dari gambar yang saya kasih, dan untuk komponen bisa pakai dari referensi ui yang saya kasih : https://uiarc.dev/

This project was built with [Lovable](https://lovable.dev).

## Barcode scanning

Choose an area and conveyor, then start a scan. The camera captures all detected barcodes in each frame using the browser's BarcodeDetector API. Camera decoding requires a supported browser and HTTPS (or localhost); the app shows a fallback message when decoding is unavailable. Barcode input accepts multiple codes, and Load demo batch adds 12 sample cartons explicitly.

Each carton must have a unique barcode. Repeated reads of the same code count once within a session; product barcodes shared by multiple cartons cannot identify individual cartons.

After stopping, select individual cartons or all cartons across pages and assign SKU and production line in the modal. Recent scans contains saved transactions with unassigned cartons, with assignment available per carton in details or across selected pending transactions. A transaction moves to History only after every carton has both SKU and production line; History and its details are read only. The scan screen shows the last saved scan as Last transaction scanned. Delete buttons beside carton checkboxes remove tags during review or pending assignment after confirmation, update carton totals, and remove an empty pending transaction after its last tag is deleted. SKU is entered manually; production line is selected from the Line 1–3 dropdown. Transaction and session identifiers stay internal; the interface identifies saved scans by their date and location.

Each barcode detail shows No. Mat SAP, Description, No. SKU SAP, Recipient Name, Lot. No, Batch Vendor, Quantity Used, and Quantity Scan. The assignment modal contains only SAP SKU and production line. Existing barcode metadata is preserved when those assignments change. Quantity Scan is recorded automatically as one per unique carton barcode. Quantity Used remains pending until machine output is supplied; `applyMachineOutput` is the adapter boundary for matching machine quantities to carton barcodes. The machine endpoint, transport, and quantity units are not configured yet.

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
