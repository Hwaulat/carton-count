import { createFileRoute } from "@tanstack/react-router";
import { CartonCountApp } from "@/components/carton-count-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Carton Count — RFID Carton Scanner" },
      {
        name: "description",
        content: "Mobile-first RFID carton scanning demo with simulated bulk reads and local transaction history.",
      },
      { property: "og:title", content: "Carton Count — RFID Carton Scanner" },
      {
        property: "og:description",
        content: "Simulate bulk RFID tag reads, review unique tags, and save scan transactions on this device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartonCountApp,
});
