import { createFileRoute } from "@tanstack/react-router";
import { CartonCountApp } from "@/components/carton-count-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Carton Count — Batch Barcode Scanner" },
      {
        name: "description",
        content:
          "Scan multiple carton barcodes together, assign SKU and production line, and save transactions locally.",
      },
      { property: "og:title", content: "Carton Count — Batch Barcode Scanner" },
      {
        property: "og:description",
        content:
          "Capture multiple carton barcodes, review results, and save scan transactions on this device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartonCountApp,
});
