// Import FIRST in a node script that must read the skills v4 tables as they were before the warrior & archer rework (Roy 25.11:
// js/skillsv4/rework.js REWORK_ON reads ?skillswa=0): the batch-0 migration's generator and its tests describe that state.
globalThis.location ??= { search: '?skillswa=0' };
