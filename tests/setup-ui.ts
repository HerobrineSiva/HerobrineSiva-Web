import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

if (typeof URL.createObjectURL === "undefined") {
  URL.createObjectURL = (blob: Blob) => `blob:mock-url-${(blob as File).name ?? "file"}`;
}
if (typeof URL.revokeObjectURL === "undefined") {
  URL.revokeObjectURL = () => {};
}

afterEach(cleanup);
