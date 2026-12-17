import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vitest";
import { CartonCountApp } from "@/components/carton-count-app";
import { readSavedTransactions } from "@/lib/carton-scan";
beforeAll(() => {
  Object.defineProperty(window, "PointerEvent", { configurable: true, value: MouseEvent });
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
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
  await screen.findByRole("button", { name: "Load demo batch" });
}
function enterAssignment() {
  const dialog = screen.getByRole("dialog", { name: "Assign SKU & production line" });
  fireEvent.change(within(dialog).getByLabelText("No. SKU SAP"), {
    target: { value: "WATER-600" },
  });
  expect(within(dialog).getByRole("button", { name: "Apply scan details" })).toBeDisabled();
  fireEvent.change(within(dialog).getByRole("combobox", { name: "Production line" }), {
    target: { value: "2" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Apply scan details" }));
}
it("requires global assignment after stopping, removes all checkboxes, and saves directly to History", async () => {
  await start();
  fireEvent.click(screen.getByRole("button", { name: "Load demo batch" }));
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  const dialog = screen.getByRole("dialog", { name: "Assign SKU & production line" });
  expect(within(dialog).getByRole("button", { name: "Apply scan details" })).toBeDisabled();
  expect(within(dialog).queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: "Assign SKU & production line" })).toBeInTheDocument();
  expect(readSavedTransactions(window.localStorage)).toHaveLength(0);
  enterAssignment();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete tag TAG012" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete tag" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(screen.getByRole("button", { name: "Save transaction" }));
  await waitFor(() => expect(readSavedTransactions(window.localStorage)[0]?.tags).toHaveLength(11));
  expect(
    readSavedTransactions(window.localStorage)[0]?.tags.every(
      (tag) => tag.sku === "WATER-600" && tag.productionLine === "2",
    ),
  ).toBe(true);
  expect(screen.getByRole("heading", { name: "Last transaction scanned" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "History" }));
  expect(screen.getByRole("button", { name: /^View scan from/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Assign SKU & line" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^View scan from/ }));
  expect(screen.getByText("Assigned transaction · read only")).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Delete tag/ })).not.toBeInTheDocument();
}, 20000);
it("can discard the mandatory assignment flow without saving an incomplete transaction", async () => {
  await start();
  fireEvent.click(screen.getByRole("button", { name: "Load demo batch" }));
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  fireEvent.click(screen.getByRole("button", { name: "Discard scan" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Discard this scan?" })).getByRole("button", {
      name: "Discard scan",
    }),
  );
  expect(readSavedTransactions(window.localStorage)).toHaveLength(0);
  expect(
    screen.queryByRole("dialog", { name: "Assign SKU & production line" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Start scan/ })).toBeInTheDocument();
}, 15000);
it("cannot save an empty scan and does not request assignment for zero cartons", async () => {
  await start();
  fireEvent.click(screen.getByRole("button", { name: /Stop scan/ }));
  expect(
    screen.queryByRole("dialog", { name: "Assign SKU & production line" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
}, 15000);
