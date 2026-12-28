import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const names = (file: string) => {
  const bytes = readFileSync(`public/models/${file}.glb`);
  const { nodes } = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12))) as { nodes: { name: string; mesh?: number }[] };
  return new Set(nodes.filter(({ name, mesh }) => mesh !== undefined && !name.includes("~")).map(({ name }) => name));
};

it("phones have every vehicle the computer has", () => expect(names("vehicles-phone")).toEqual(names("vehicles")));
