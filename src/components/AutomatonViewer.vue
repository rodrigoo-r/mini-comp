<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Automaton, Trace } from '../api/Automata'

const props = defineProps<{
    automaton: Automaton,
    trace?: Trace | null
}>();

// @ts-ignore (usado en la plantilla pug)
const uid = useId();
const R = 20;
const GAP = 110;
const PAD_X = 60;
const Y = 85;

// @ts-ignore (usado en la plantilla pug)
const width = computed(() => PAD_X * 2 + (props.automaton.states - 1) * GAP);

function x(state: number) {
    return PAD_X + state * GAP;
}

// Agrupa transiciones con mismo origen/destino en una sola arista
// @ts-ignore (usado en la plantilla pug)
const edges = computed(() => {
    const map = new Map<string, { from: number, to: number, labels: string[] }>();
    for (const t of props.automaton.transitions) {
        const key = `${t.from}-${t.to}`;
        if (!map.has(key)) map.set(key, { from: t.from, to: t.to, labels: [] });
        map.get(key)!.labels.push(t.label);
    }
    return [...map.values()].map(e => ({ ...e, key: `${e.from}-${e.to}`, label: e.labels.join(' | ') }));
});

// @ts-ignore (usado en la plantilla pug)
const usedEdges = computed(() => {
    const s = new Set<string>();
    props.trace?.steps.forEach(st => { if (st.to !== null) s.add(`${st.from}-${st.to}`); });
    return s;
});

const visited = computed(() => new Set(props.trace?.path ?? []));
const finalState = computed(() => props.trace ? props.trace.path[props.trace.path.length - 1] : null);

// @ts-ignore (usado en la plantilla pug)
function stateClass(i: number) {
    if (!props.trace) return '';
    if (i === finalState.value) return props.trace.accepted ? 'state-accept' : 'state-reject';
    return visited.value.has(i) ? 'state-visited' : '';
}

// @ts-ignore (usado en la plantilla pug)
function forwardPath(from: number, to: number) {
    if (from === to) {
        const cx = x(from);
        return `M ${cx - 12} ${Y - R + 4} C ${cx - 30} ${Y - 70}, ${cx + 30} ${Y - 70}, ${cx + 12} ${Y - R + 4}`;
    }
    if (to === from + 1) {
        return `M ${x(from) + R} ${Y} L ${x(to) - R - 2} ${Y}`;
    }
    // Aristas que saltan estados: arco por debajo
    const x1 = x(from), x2 = x(to);
    const dir = to > from ? 1 : -1;
    const depth = 30 + Math.abs(to - from) * 12;
    return `M ${x1 + dir * 8} ${Y + R - 2} Q ${(x1 + x2) / 2} ${Y + R + depth}, ${x2 - dir * 8} ${Y + R + 2}`;
}

// @ts-ignore (usado en la plantilla pug)
function labelPos(from: number, to: number) {
    if (from === to) return { x: x(from), y: Y - 62 };
    if (to === from + 1) return { x: (x(from) + x(to)) / 2, y: Y - 8 };
    return { x: (x(from) + x(to)) / 2, y: Y + R + 22 + Math.abs(to - from) * 6 };
}
</script>

<template lang="pug">
svg.automaton(:viewBox="`0 0 ${width} 150`" :style="{ maxWidth: width + 'px' }" role="img" :aria-label="`Autómata para ${automaton.name}`")
    defs
        marker(:id="`arrow-${uid}`" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse")
            path(d="M 0 0 L 10 5 L 0 10 z" fill="#555")
        marker(:id="`arrow-hl-${uid}`" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse")
            path(d="M 0 0 L 10 5 L 0 10 z" fill="#2196f3")

    //- Flecha de inicio
    line(:x1="x(automaton.start) - R - 32" :y1="Y" :x2="x(automaton.start) - R - 2" :y2="Y" stroke="#555" stroke-width="1.5" :marker-end="`url(#arrow-${uid})`")

    g(v-for="e in edges" :key="e.key")
        path(
            :d="forwardPath(e.from, e.to)"
            fill="none"
            :class="usedEdges.has(e.key) ? 'edge-hl' : 'edge'"
            :marker-end="`url(#${usedEdges.has(e.key) ? 'arrow-hl' : 'arrow'}-${uid})`"
        )
        text.edge-label(
            :x="labelPos(e.from, e.to).x"
            :y="labelPos(e.from, e.to).y"
            text-anchor="middle"
            :class="usedEdges.has(e.key) ? 'edge-label-hl' : ''"
        ) {{ e.label }}

    g(v-for="i in automaton.states" :key="i - 1" :class="stateClass(i - 1)")
        circle.state(:cx="x(i - 1)" :cy="Y" :r="R")
        circle.state-inner(v-if="automaton.accepting.includes(i - 1)" :cx="x(i - 1)" :cy="Y" :r="R - 4")
        text.state-label(:x="x(i - 1)" :y="Y + 4" text-anchor="middle") q{{ i - 1 }}
</template>

<style scoped lang="scss">
.automaton {
    width: 100%;
    height: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.edge {
    stroke: #555;
    stroke-width: 1.5;
}

.edge-hl {
    stroke: #2196f3;
    stroke-width: 2.5;
}

.edge-label {
    font-size: 12px;
    fill: #333;
}

.edge-label-hl {
    fill: #2196f3;
    font-weight: 700;
}

.state,
.state-inner {
    fill: #fff;
    stroke: #333;
    stroke-width: 1.5;
}

.state-inner {
    fill: none;
}

.state-label {
    font-size: 12px;
    fill: #333;
}

.state-visited .state {
    fill: #e3f2fd;
    stroke: #2196f3;
}

.state-accept .state {
    fill: #c8e6c9;
    stroke: #4caf50;
}

.state-accept .state-inner {
    stroke: #4caf50;
}

.state-reject .state {
    fill: #ffcdd2;
    stroke: #e53935;
}
</style>
