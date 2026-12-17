import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vitest";
import { CartonCountApp } from "@/components/carton-count-app";
import { readSavedTransactions } from "@/lib/carton-scan";
const frames: { rawValue: string }[][] = [];
beforeAll(() => {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }) },
  });
  Object.defineProperty(window, "BarcodeDetector", {
    configurable: true,
    value: class {
      async detect() {
        return frames.shift() ?? [];
      }
    },
  });
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
    configurable: true,
    get: () => 2,
  });
  HTMLMediaElement.prototype.play = async () => {};
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: MouseEvent });
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  frames.length = 0;
  window.localStorage.clear();
});
async function start() {
  window.localStorage.setItem("carton-count.session.v1", JSON.stringify({ nik: "000001" }));
  render(<CartonCountApp />);
  fireEvent.click(await screen.findByRole("button", { name: /Start scan/ }));
  const setup = screen.getByRole("dialog", { name: "Select an area and conveyor" });
  fireEvent.keyDown(within(setup).getByRole("combobox", { name: "Area" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Area A" }));
  fireEvent.keyDown(within(setup).getByRole("combobox", { name: "Conveyor" }), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: "Conveyor 1" }));
  fireEvent.click(within(setup).getByRole("button", { name: /Start scan/ }));
  await screen.findByText("LIVE CAMERA");
  expect(screen.queryByLabelText("Barcode input")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Load demo batch" })).not.toBeInTheDocument();
  for (const label of ["Read events", "Duplicates", "Invalid"])
    expect(screen.queryByText(label)).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Recent scans" })).not.toBeInTheDocument();
}
async function scan(codes: string) {
  frames.push(
    codes
      .split(/\s+/)
      .filter(Boolean)
      .map((rawValue) => ({ rawValue })),
  );
  await waitFor(() => expect(frames).toHaveLength(0), { timeout: 2500 });
}

function assign(sku: string, line: string, barcode: string) {
  const dialog = screen.getByRole("dialog", { name: "Assign SKU & production line" });
  expect(within(dialog).getByText(new RegExp(`Barcode: ${barcode}`))).toBeInTheDocument();
  fireEvent.change(within(dialog).getByLabelText("No. SKU SAP"), { target: { value: sku } });
  fireEvent.change(within(dialog).getByRole("combobox", { name: "Production line" }), {
    target: { value: line },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save tag details" }));
}
async function saveAndRead() {
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(screen.getByRole("button", { name: "Save transaction" }));
  await waitFor(() => expect(readSavedTransactions(window.localStorage)).toHaveLength(1));
  expect(screen.queryByRole("heading", { name: "Recent scans" })).not.toBeInTheDocument();
  return readSavedTransactions(window.localStorage)[0]!;
}
it("lets an operator assign one tag immediately, scan another, and save different SKU and line per tag", async () => {
  await start();
  await scan("CTN1");
  fireEvent.click(screen.getByRole("button", { name: "Assign details for CTN1" }));
  assign("WATER-600", "1", "CTN1");
  expect(screen.getByRole("button", { name: /Stop scan/ })).toBeInTheDocument();
  await scan("CTN2");
  fireEvent.click(screen.getByRole("button", { name: "Assign details for CTN2" }));
  assign("COFFEE-200", "2", "CTN2");
  await scan("CTN1");
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  expect(
    screen.queryByRole("dialog", { name: "Assign SKU & production line" }),
  ).not.toBeInTheDocument();
  const transaction = await saveAndRead();
  expect(transaction.tags).toHaveLength(2);
  expect(transaction.tags[0]).toMatchObject({
    tagId: "CTN1",
    sku: "WATER-600",
    productionLine: "1",
  });
  expect(transaction.tags[1]).toMatchObject({
    tagId: "CTN2",
    sku: "COFFEE-200",
    productionLine: "2",
  });
  fireEvent.click(screen.getByRole("button", { name: "History" }));
  fireEvent.click(screen.getByRole("button", { name: /^View scan from/ }));
  expect(screen.getByText("Assigned transaction · read only")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Assign details/ })).not.toBeInTheDocument();
}, 20000);
it("collects tags first, then requires individual assignments without leaking values to the next tag", async () => {
  await start();
  await scan("CTN1\nCTN2\nCTN3");
  expect(
    screen.queryByRole("dialog", { name: "Assign SKU & production line" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  const dialog = screen.getByRole("dialog", { name: "Assign SKU & production line" });
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: "Assign SKU & production line" })).toBeInTheDocument();
  assign("SKU-A", "1", "CTN1");
  expect(screen.getByLabelText("No. SKU SAP")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Save tag details" })).toBeDisabled();
  expect(readSavedTransactions(window.localStorage)).toHaveLength(0);
  assign("SKU-B", "2", "CTN2");
  fireEvent.click(screen.getByRole("button", { name: "Remove this tag" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Delete scanned tag?" })).getByRole("button", {
      name: "Delete tag",
    }),
  );
  const transaction = await saveAndRead();
  expect(transaction.tags.map((tag) => tag.tagId)).toEqual(["CTN1", "CTN2"]);
  expect(transaction.tags.map((tag) => tag.sku)).toEqual(["SKU-A", "SKU-B"]);
}, 20000);
it("can defer a tag during active scanning, but cannot save it unassigned after stopping", async () => {
  await start();
  await scan("CTN1");
  fireEvent.click(screen.getByRole("button", { name: "Assign details for CTN1" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue scanning" }));
  await scan("CTN2");
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  expect(screen.getByRole("dialog", { name: "Assign SKU & production line" })).toBeInTheDocument();
  expect(readSavedTransactions(window.localStorage)).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Discard scan" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Discard this scan?" })).getByRole("button", {
      name: "Discard scan",
    }),
  );
  expect(screen.getByRole("button", { name: /Start scan/ })).toBeInTheDocument();
  expect(readSavedTransactions(window.localStorage)).toHaveLength(0);
}, 15000);
it("keeps save disabled for an empty scan", async () => {
  await start();
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(
    screen.queryByRole("dialog", { name: "Assign SKU & production line" }),
  ).not.toBeInTheDocument();
}, 15000);
it("adds one dummy tag per button click and requires separate assignments before saving", async () => {
  await start();
  const add = screen.getByRole("button", { name: "Add dummy data" });
  fireEvent.click(add);
  fireEvent.click(add);
  expect(screen.getByRole("button", { name: "Assign details for DUMMY001" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Assign details for DUMMY002" })).toBeInTheDocument();
  expect(screen.getAllByText("Dummy")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Assign details for DUMMY001" }));
  assign("DUMMY-SKU-A", "1", "DUMMY001");
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  assign("DUMMY-SKU-B", "2", "DUMMY002");
  const transaction = await saveAndRead();
  expect(transaction.tags.every((tag) => tag.isDummy)).toBe(true);
  expect(transaction.tags.map((tag) => tag.sku)).toEqual(["DUMMY-SKU-A", "DUMMY-SKU-B"]);
}, 15000);
