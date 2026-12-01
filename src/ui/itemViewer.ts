import type { ItemArtDefinition } from "./itemArt.ts";
import "./itemViewer.css";

export interface ItemViewerOptions {
  art: ItemArtDefinition;
  name: string;
  lines: string[];
  useDeskCutout?: boolean;
}

/**
 * Renders the item inspection stage. Animations are purely visual: no game state,
 * records or narration is changed here.
 */
export function mountItemViewer(container: HTMLElement, options: ItemViewerOptions): void {
  const { art, name, lines, useDeskCutout = false } = options;
  const frontSrc = useDeskCutout ? art.deskFront : art.front;
  const backSrc = useDeskCutout ? (art.deskBack ?? art.back) : art.back;

  const viewer = document.createElement("div");
  viewer.className = useDeskCutout ? "item-viewer item-viewer--cutout" : "item-viewer";
  viewer.dataset.mode = art.mode;

  const stage = document.createElement("div");
  stage.className = "item-stage";

  const imageButton = document.createElement("button");
  imageButton.type = "button";
  imageButton.className = "item-image-button";

  let toggleLabel = "凑近细看";
  let togglePressed = false;

  if (art.mode === "zoom") {
    const image = document.createElement("img");
    image.className = "item-image";
    image.src = frontSrc;
    image.alt = art.alt;
    image.draggable = false;
    imageButton.setAttribute("aria-label", `凑近细看${name}`);
    imageButton.append(image);
    stage.append(imageButton);
  } else if (art.mode === "open" && backSrc) {
    const back = document.createElement("img");
    back.className = "item-image item-image-open";
    back.src = backSrc;
    back.alt = art.backAlt ?? `${name}的内页`;
    back.draggable = false;
    stage.append(back);
    const cover = document.createElement("div");
    cover.className = "item-cover";
    const front = document.createElement("img");
    front.className = "item-image";
    front.src = frontSrc;
    front.alt = art.alt;
    front.draggable = false;
    cover.append(front);
    stage.append(cover);
    imageButton.setAttribute("aria-label", `翻开查看${name}`);
    imageButton.classList.add("item-image-button--cover");
    stage.append(imageButton);
    toggleLabel = "翻开账本";
  } else if (art.mode === "flip" && backSrc) {
    const flip = document.createElement("div");
    flip.className = "item-flip";
    const frontFace = document.createElement("div");
    frontFace.className = "item-face item-face-front";
    const front = document.createElement("img");
    front.className = "item-image";
    front.src = frontSrc;
    front.alt = art.alt;
    front.draggable = false;
    frontFace.append(front);
    const backFace = document.createElement("div");
    backFace.className = "item-face item-face-back";
    const back = document.createElement("img");
    back.className = "item-image";
    back.src = backSrc;
    back.alt = art.backAlt ?? `${name}的背面`;
    back.draggable = false;
    const backText = document.createElement("p");
    backText.className = "item-back-text";
    backText.textContent = (art.backText ?? []).join(" ");
    backFace.append(back, backText);
    flip.append(frontFace, backFace);
    stage.append(flip);
    imageButton.setAttribute("aria-label", `翻到${name}的背面`);
    stage.append(imageButton);
    toggleLabel = "翻到背面";
  }

  const controls = document.createElement("div");
  controls.className = "item-controls";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "item-toggle";
  toggle.textContent = toggleLabel;

  const notes = document.createElement("div");
  notes.className = "item-notes";
  notes.hidden = true;
  for (const text of art.backText ?? []) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    notes.append(paragraph);
  }

  const description = document.createElement("div");
  description.className = "item-description";
  for (const text of lines) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    description.append(paragraph);
  }

  function setPressed(pressed: boolean): void {
    togglePressed = pressed;
    viewer.classList.toggle("is-pressed", pressed);
    if (art.mode === "zoom") toggle.textContent = pressed ? "放远些" : "凑近细看";
    else if (art.mode === "open") toggle.textContent = pressed ? "合上账本" : "翻开账本";
    else toggle.textContent = pressed ? "翻回正面" : "翻到背面";
    imageButton.setAttribute("aria-pressed", String(pressed));
    toggle.setAttribute("aria-pressed", String(pressed));
    notes.hidden = !pressed;
  }

  function togglePressedState(): void {
    setPressed(!togglePressed);
  }

  imageButton.addEventListener("click", togglePressedState);
  toggle.addEventListener("click", togglePressedState);
  controls.append(toggle);
  viewer.append(stage, controls, notes, description);
  setPressed(false);
  container.replaceChildren(viewer);
}

