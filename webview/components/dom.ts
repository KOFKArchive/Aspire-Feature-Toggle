/** Builds an element. Text is set with textContent, so data is never parsed as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

/** Builds a button that runs onClick. */
export function button(
    className: string,
    text: string,
    onClick: () => void,
    disabled = false,
): HTMLButtonElement {
    const node = el("button", className, text);
    node.type = "button";
    node.disabled = disabled;
    node.addEventListener("click", onClick);
    return node;
}
