import { parsePlan, serialize } from "./plan.js";
import { scene } from "./scene.js";

const statusText = document.querySelector("#status");
const file = document.querySelector("#file");
const storageKey = "room-planner.v1";

function storageStatus(saved) {
  statusText.textContent = saved ? "Saved locally" : "Not saved";
  statusText.className = saved ? "saved" : "error";
}

export function save() {
  try {
    localStorage.setItem(storageKey, serialize(scene.items));
    storageStatus(true);
  } catch (error) {
    console.error("Unable to save the plan locally", error);
    storageStatus(false);
  }
}

export function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      scene.items = parsePlan(saved);
      storageStatus(true);
    }
  } catch (error) {
    console.error("Unable to load the local plan", error);
    storageStatus(false);
    alert("Could not load the local plan. Export your work before closing this page.");
  }
}

document.querySelector("#export").onclick = () => {
  const blob = new Blob([serialize(scene.items)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "room-plan.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

export function setupImport(fitPlan) {
  document.querySelector("#import").onclick = () => file.click();
  file.onchange = async () => {
    const [source] = file.files;
    if (!source) return;
    file.value = "";
    let imported;
    try {
      imported = parsePlan(await source.text());
    } catch (error) {
      console.error("Unable to import the plan", error);
      alert("Cannot import this file. Choose a valid Room Planner JSON file.");
      return;
    }
    if (scene.items.length && !confirm("Replace the current plan with the imported plan?")) return;
    scene.items = imported;
    save();
    fitPlan();
  };
}
