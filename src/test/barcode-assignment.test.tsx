import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { CartonCountApp } from "@/components/carton-count-app";
import {
  createScanSession,
  createScanTransaction,
  recordBarcodeBatch,
  stopScanSession,
  saveScanTransaction,
  readSavedTransactions,
} from "@/lib/carton-scan";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

it("assigns saved transactions in a modal, then selects cartons across detail pages", async () => {
  window.localStorage.setItem("carton-count.session.v1", JSON.stringify({ nik: "000001" }));
  const timestamp = "2026-12-16T01:00:00Z";
  const session = recordBarcodeBatch(
    createScanSession("batch", timestamp),
    Array.from({ length: 12 }, (_, i) => `CTN${i + 1}`),
    timestamp,
  );
  session.tags = session.tags.map((tag) => ({
    ...tag,
    materialSap: "MAT-001",
    description: "Mineral Water 600 ml",
    recipientName: "Warehouse A",
    lotNo: "LOT-001",
    batchVendor: "VENDOR-01",
  }));
  const transaction = createScanTransaction(
    stopScanSession(session, timestamp),
    timestamp,
    "TRX-BATCH",
  );
  saveScanTransaction(window.localStorage, transaction);
  render(<CartonCountApp />);
  await screen.findByRole("button", { name: "History" });
  fireEvent.click(screen.getByRole("button", { name: "History" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Select all transactions" }));
  fireEvent.click(screen.getByRole("button", { name: "Assign SKU & line" }));
  fireEvent.change(screen.getByLabelText("No. SKU SAP"), { target: { value: "WATER-600" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Production line" }), {
    target: { value: "2" },
  });
  expect(screen.queryByText("Barcode information")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("No. Mat SAP")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Apply assignment" }));
  await waitFor(() =>
    expect(
      readSavedTransactions(window.localStorage)[0]?.tags.every(
        (tag) =>
          tag.sku === "WATER-600" &&
          tag.productionLine === "2" &&
          tag.materialSap === "MAT-001" &&
          tag.description === "Mineral Water 600 ml" &&
          tag.recipientName === "Warehouse A" &&
          tag.lotNo === "LOT-001" &&
          tag.batchVendor === "VENDOR-01" &&
          tag.quantityScan === 1 &&
          tag.quantityUsed === undefined,
      ),
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole("button", { name: /^View scan from/ }));
  expect(screen.queryByText("TRX-BATCH")).not.toBeInTheDocument();
  expect(screen.queryByText("Transaction ID")).not.toBeInTheDocument();
  expect(screen.queryByText("Session ID")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select all cartons" }));
  expect(screen.getByText("12 selected")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByRole("checkbox", { name: "Select carton CTN12" })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select carton CTN12" }));
  expect(screen.getByText("11 selected")).toBeInTheDocument();
});
