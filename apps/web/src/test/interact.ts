import { fireEvent, screen } from "@testing-library/react";

export const click = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

export const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** Opens a Radix select and picks an option. It listens to the keyboard, not to clicks, in jsdom. */
export async function choose(select: HTMLElement, option: RegExp | string) {
  fireEvent.keyDown(select, { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: option }), { key: "Enter" });
}

/** Opens a menu by the name of its button, and picks one of its items. */
export async function pick(menu: string, item: RegExp | string): Promise<void> {
  fireEvent.keyDown(await screen.findByRole("button", { name: menu }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}
