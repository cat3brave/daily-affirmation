import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import BirdViewPanel from "./BirdViewPanel";

it("空に短いひと言を表示する", () => {
  render(<BirdViewPanel />);
  expect(screen.getByRole("heading")).toHaveTextContent("少しだけ、空を眺めてひと息。");
});
