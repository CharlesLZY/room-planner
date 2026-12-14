const tools = document.querySelectorAll("[data-tool]");

function showChoices(group, open) {
  group.querySelector(".choices").hidden = !open;
  group.querySelector(".more").setAttribute("aria-expanded", open);
}

function choose(option) {
  const group = option.closest(".split");
  const button = group.querySelector("[data-tool]");
  button.dataset.tool = option.dataset.kind;
  button.title = option.title;
  button.replaceChildren(...option.cloneNode(true).childNodes);
  showChoices(group, false);
  return button;
}

export function setupToolbar(activate) {
  for (const group of document.querySelectorAll(".split")) {
    const choices = group.querySelector(".choices");
    const more = group.querySelector(".more");
    choose(choices.firstElementChild);
    more.onclick = () => showChoices(group, choices.hidden);
    for (const option of choices.children) {
      option.onclick = () => {
        const button = choose(option);
        button.focus();
        activate(button.dataset.tool);
      };
    }
    document.addEventListener("pointerdown", event => {
      if (!group.contains(event.target)) showChoices(group, false);
    });
    group.addEventListener("focusout", event => {
      if (!group.contains(event.relatedTarget)) showChoices(group, false);
    });
    group.addEventListener("keydown", event => {
      if (event.key === "Escape" && !choices.hidden) {
        event.stopPropagation();
        more.focus();
        showChoices(group, false);
      }
    });
  }
  for (const button of tools) {
    button.onclick = () => {
      const group = button.closest(".split");
      if (group) showChoices(group, false);
      activate(button.dataset.tool);
    };
  }
}

export function highlightTool(tool) {
  if (tool === "select") choose(document.querySelector('[data-kind="select"]'));
  for (const button of tools) {
    button.setAttribute("aria-pressed", button.dataset.tool === tool);
  }
}
