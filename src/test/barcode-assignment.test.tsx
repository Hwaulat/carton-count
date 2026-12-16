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
  isTransactionAssigned,
} from "@/lib/carton-scan";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
function seed(count = 12) {
  window.localStorage.setItem("carton-count.session.v1", JSON.stringify({ nik: "000001" }));
  const timestamp = "2026-12-16T01:00:00Z";
  const session = recordBarcodeBatch(
    createScanSession("batch", timestamp),
    Array.from({ length: count }, (_, i) => `CTN${i + 1}`),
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
}
async function openRecent() {
  render(<CartonCountApp />);
  await screen.findByRole("heading", { name: "Recent scans" });
  expect(screen.getByRole("heading", { name: "Last transaction scanned" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^View scan from/ }));
}
function assign() {
  fireEvent.click(screen.getByRole("button", { name: "Assign SKU & line" }));
  fireEvent.change(screen.getByLabelText("No. SKU SAP"), { target: { value: "WATER-600" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Production line" }), {
    target: { value: "2" },
  });
  expect(screen.queryByText("Barcode information")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Apply assignment" }));
}
it("deletes a selected carton across pages and moves the completed assignment from Recent scans to read-only History", async () => {
  seed();
  await openRecent();
  expect(screen.queryByText("TRX-BATCH")).not.toBeInTheDocument();
  expect(screen.queryByText("Session ID")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select all cartons" }));
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  expect(screen.getByRole("checkbox", { name: "Select carton CTN12" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Delete tag CTN12" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep tag" }));
  expect(readSavedTransactions(window.localStorage)[0]?.tags).toHaveLength(12);
  fireEvent.click(screen.getByRole("button", { name: "Delete tag CTN12" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete tag" }));
  await waitFor(() =>
    expect(readSavedTransactions(window.localStorage)[0]?.totalUniqueTags).toBe(11),
  );
  expect(screen.getByText("11 selected")).toBeInTheDocument();
  assign();
  await waitFor(() =>
    expect(isTransactionAssigned(readSavedTransactions(window.localStorage)[0]!)).toBe(true),
  );
  expect(
    readSavedTransactions(window.localStorage)[0]?.tags.every(
      (tag) =>
        tag.sku === "WATER-600" && tag.productionLine === "2" && tag.materialSap === "MAT-001",
    ),
  ).toBe(true);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Assign SKU & line" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Delete tag/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByText("No unassigned scans")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "History" }));
  expect(screen.getByRole("button", { name: /^View scan from/ })).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Assign SKU & line" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^View scan from/ }));
  expect(screen.getByText("Assigned transaction · read only")).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
}, 15000);
it("keeps partially assigned transactions in Recent scans and excludes them from History", async () => {
  seed(2);
  await openRecent();
  fireEvent.click(screen.getByRole("checkbox", { name: "Select carton CTN1" }));
  assign();
  expect(readSavedTransactions(window.localStorage)[0]?.tags[0]?.sku).toBe("WATER-600");
  expect(screen.queryByRole("checkbox", { name: "Select carton CTN1" })).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Select carton CTN2" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("button", { name: /^View scan from/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "History" }));
  expect(screen.getByText("No assigned transactions")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^View scan from/ })).not.toBeInTheDocument();
});
it("assigns all pending transactions from Recent scans and removes a saved scan when its last tag is deleted", async () => {
  seed(1);
  await openRecent();
  fireEvent.click(screen.getByRole("button", { name: "Delete tag CTN1" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete tag" }));
  await waitFor(() => expect(readSavedTransactions(window.localStorage)).toHaveLength(0));
  expect(screen.getByText("No unassigned scans")).toBeInTheDocument();
  cleanup();
  seed(2);
  render(<CartonCountApp />);
  await screen.findByRole("heading", { name: "Recent scans" });
  fireEvent.click(screen.getByRole("checkbox", { name: "Select all transactions" }));
  assign();
  expect(isTransactionAssigned(readSavedTransactions(window.localStorage)[0]!)).toBe(true);
  expect(screen.getByText("No unassigned scans")).toBeInTheDocument();
});
