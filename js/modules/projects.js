import { saveProject, loadLatestProject } from "./storage.js";

export function createProjectSnapshot(state, layout) {
    return {
        id: state.projectId,
        name: state.projectName,
        updatedAt: Date.now(),
        mode: state.activeMode,
        activeSourceId: state.activeSourceId,
        experimentSpec: state.experimentSpec ?? null,
        layout,
        sources: state.sources.map(source => ({
            id: source.id, name: source.name, type: source.type, format: source.format ?? null,
            text: source.text ?? null, dataset: source.dataset ?? null,
            analysis: source.analysis ?? null, dataUrl: source.dataUrl ?? null
        }))
    };
}
export async function persistProject(state, layout) {
    const project = createProjectSnapshot(state, layout);
    await saveProject(project);
    return project;
}
export async function restoreLatest() { return loadLatestProject(); }
