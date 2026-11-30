<script setup lang="ts">
// @ts-ignore
import TopLevelCard from './TopLevelCard.vue'
// @ts-ignore
import TopLevelCardHeader from './TopLevelCardHeader.vue'
import { ref, nextTick } from 'vue'
import Lexer from '../api/Lexer'
import Parser from '../api/Parser'
// @ts-ignore
import Token, { tokenTypeToString, getTokenClass } from '../api/Token'
// @ts-ignore
import maxChars from '../api/MaxChars'
// @ts-ignore
import ASTViewer from './ASTViewer.vue'
// @ts-ignore
import TokenTypeToRegex from '../api/TokenTypeToRegex'
import { TokenType } from '../api/Token'
import AST from '../api/AST'
import { getAutomaton, simulate, lexemeOf } from '../api/Automata'
// @ts-ignore
import AutomatonViewer from './AutomatonViewer.vue'
import { computed } from 'vue'
import { buildLexicalGroups, buildConversion } from '../api/Report'

const inputText = ref('Given(Transaction t{Amount}, Client c{Money}) -> Such(t.Amount > c.Money) -> Reject')
const loading = ref(false)
const lexer = new Lexer()
const parser = new Parser()
const tokens = ref<Token[]>([]);
const ast = ref<AST | null>(null);
const selected = ref(0);

type AnalysisError = { stage: 'lexer' | 'parser', message: string };
const error = ref<AnalysisError | null>(null);

function errorMessage(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

// Ejecuta ambas fases; si alguna falla, deja el resultado parcial y guarda el error.
function analyze() {
    error.value = null;
    selected.value = 0;

    try {
        tokens.value = lexer.lex(inputText.value);
    } catch (e) {
        tokens.value = [];
        ast.value = null;
        error.value = { stage: 'lexer', message: errorMessage(e) };
        return;
    }

    try {
        ast.value = parser.parse(tokens.value);
    } catch (e) {
        ast.value = null;
        error.value = { stage: 'parser', message: errorMessage(e) };
    }
}

analyze();

// @ts-ignore (usado en la plantilla pug)
function tokenCategory(type: TokenType): string {
    switch (type) {
        case TokenType.Given:
        case TokenType.Reject:
        case TokenType.Strict:
        case TokenType.Such:
            return 'Palabra reservada';
        case TokenType.Identifier:
            return 'Identificador';
        case TokenType.StringLiteral:
        case TokenType.NumberLiteral:
            return 'Literal';
        case TokenType.LessThan:
        case TokenType.GreaterThan:
        case TokenType.LessThanOrEqual:
        case TokenType.GreaterThanOrEqual:
        case TokenType.Equal:
        case TokenType.NotEqual:
            return 'Operador relacional';
        case TokenType.Plus:
        case TokenType.Minus:
        case TokenType.Multiply:
        case TokenType.Divide:
            return 'Operador aritmético';
        default:
            return 'Delimitador';
    }
}

const selectedToken = computed(() => tokens.value[selected.value] ?? null);
const selectedAutomaton = computed(() => selectedToken.value ? getAutomaton(selectedToken.value.type) : null);
// @ts-ignore (usado en la plantilla pug)
const selectedTrace = computed(() =>
    selectedToken.value && selectedAutomaton.value
        ? simulate(selectedAutomaton.value, lexemeOf(selectedToken.value))
        : null
);

// Secciones 2.1 y 2.1.1 (solo presentación, a partir de los tokens ya generados)
// @ts-ignore (usado en la plantilla pug)
const lexicalGroups = computed(() => buildLexicalGroups(tokens.value));
// @ts-ignore (usado en la plantilla pug)
const conversion = computed(() =>
    selectedToken.value ? buildConversion(selectedToken.value.type, lexemeOf(selectedToken.value)) : null
);

// Un autómata por cada tipo de token presente en la entrada
// @ts-ignore (usado en la plantilla pug)
const usedTypes = computed(() => {
    const seen = new Map<TokenType, number>();
    tokens.value.forEach((t, i) => { if (!seen.has(t.type)) seen.set(t.type, i); });
    return [...seen.entries()].map(([type, firstIndex]) => ({ type, firstIndex }));
});

// @ts-ignore
async function lex() {
    if (loading.value) return;
    loading.value = true;

    try {
        // Deja que se pinte el estado de carga antes del análisis síncrono
        await nextTick();
        analyze();
    } catch (e) {
        // Error inesperado (no del lexer/parser): se muestra igual en la interfaz
        error.value = { stage: 'parser', message: errorMessage(e) };
    } finally {
        loading.value = false;
    }
}
</script>

<template lang="pug">
main
    .p-5(class="md:grid md:grid-cols-2 md:gap-5 pb-0")
        TopLevelCard
            TopLevelCardHeader
                strong Descripción
            .p-3
                p
                    | Este es un analizador léxico y sintáctico para un lenguaje de programación simple. 
                    | Puedes ingresar una cadena de texto en el área de entrada y hacer clic en "Enviar" para ver los tokens generados por el analizador léxico y el árbol de sintaxis abstracta (AST) generado por el analizador sintáctico.
                p.mt-3
                    | El analizador léxico divide la cadena de entrada en tokens, que son las unidades básicas del lenguaje. Cada token tiene un tipo y un valor, y se muestra en la sección de resultados.
                p.mt-3
                    | La tabla de lexemas lista cada fragmento reconocido junto con su token y patrón. Al seleccionar un lexema se muestra el autómata finito que lo reconoce y el recorrido de estados que sigue.
                p.mt-3
                    | El analizador sintáctico toma los tokens generados por el analizador léxico y construye un árbol de sintaxis abstracta (AST) que representa la estructura del programa.
        TopLevelCard
            TopLevelCardHeader
                strong Entrada
            textarea.p-3(class="w-full h-32" v-model="inputText" :disabled="loading")
            .p-3
                button.rounded-full.bg-black.text-white.p-2.w-full.font-semibold.cursor-pointer.transition.transition-all.duration-300(
                    @click="lex"
                    :class="loading ? 'cursor-not-allowed opacity-50' : ''"
                )
                    span(v-if="!loading") Enviar
                    i.fas.fa-circle-notch.fa-spin(v-else)
                .error-box.mt-3.rounded-xl.p-3.flex.gap-3.items-start(v-if="error" role="alert")
                    i.fas.fa-circle-exclamation.mt-1
                    div.min-w-0.flex-1
                        p.font-semibold
                            | Error en el analizador {{ error.stage === 'lexer' ? 'léxico' : 'sintáctico' }}
                        p.text-sm.font-mono.break-words {{ error.message }}
                    button.cursor-pointer.opacity-60(class="hover:opacity-100" @click="error = null" aria-label="Cerrar")
                        i.fas.fa-xmark
    .p-5
        TopLevelCard
            TopLevelCardHeader
                strong Resultado
            TopLevelCardHeader
                p.font-bold Analizador Léxico (Lexer)
                p.mt-3.text-sm.text-gray-500(v-if="error && error.stage === 'lexer'")
                    | No se pudieron generar los tokens:
                    span.text-red-600.ml-1 {{ error.message }}
                .text-center.mt-5.mb-5.text-center
                    .flex.items-center.justify-center
                        .token.flex(v-for="(token, i) in tokens" :key="i")
                            p(:class="getTokenClass(token.type)+'-color'") {{ token.value }}
                            div(v-if="i < tokens.length - 1 && tokens[i + 1].col_start > token.col_end + 1") &nbsp;
                    .flex.items-center.justify-center.opacity-50
                        .token.flex.items-center(v-for="(token, i) in tokens" :key="i")
                            small(:class="getTokenClass(token.type)+'-color'") {{ maxChars(getTokenClass(token.type).replace("token-", ""), token.value.length) }}
                            div(v-if="i < tokens.length - 1 && tokens[i + 1].col_start > token.col_end + 1") &nbsp;
                .token.flex.mt-2(v-for="(token, i) in tokens" :key="i")
                    .flex.gap-2.items-center
                        .token-icon-bg.bg-black.text-white.rounded-xl.flex.items-center.justify-center(
                            :class="getTokenClass(token.type)"
                        )
                            i.fa-solid.fa-i-cursor
                        .flex.items-center.gap-1
                            p.text-lg.font-bold {{ tokenTypeToString(token.type) }}
                            small.text-gray-500.flex
                                .token-punctuation-color (
                                .token-keyword-color value=
                                .token-identifier-color {{ `"${token.value}"` }}
                                .token-punctuation-color ,&nbsp;
                                .token-keyword-color pos=
                                .token-identifier-color {{ `[${token.col_start}:${token.col_end}]` }}
                                .token-punctuation-color ,&nbsp;
                                .token-keyword-color regex=
                                .token-identifier-color {{ `${TokenTypeToRegex(token.type)}` }}
                                .token-punctuation-color )
            TopLevelCardHeader
                p.font-bold Tabla de Lexemas
                small.text-gray-500 Haz clic en un lexema para ver su autómata.
                .overflow-x-auto.mt-3
                    table.lexeme-table.w-full.text-sm
                        thead
                            tr
                                th #
                                th Lexema
                                th Token
                                th Patrón
                        tbody
                            tr.cursor-pointer(
                                v-for="(token, i) in tokens" :key="i"
                                :class="i === selected ? 'row-selected' : ''"
                                @click="selected = i"
                            )
                                td.text-gray-500 {{ i + 1 }}
                                td.font-mono(:class="getTokenClass(token.type)+'-color'") {{ lexemeOf(token) }}
                                td.font-semibold {{ tokenTypeToString(token.type) }}
                                td.font-mono.text-gray-600 {{ TokenTypeToRegex(token.type) }}
            TopLevelCardHeader
                p.font-bold 2.1 Análisis léxico
                small.text-gray-500 Tokens agrupados con sus lexemas y expresiones regulares.
                .overflow-x-auto.mt-3
                    table.report-table.report-green.w-full.text-sm
                        thead
                            tr
                                th(rowspan="3") Token (Agrupador)
                                th(rowspan="3") Lexemas
                                th(colspan="3") Expresiones regulares
                            tr
                                th(rowspan="2") Notación Regex
                                th(colspan="2") Notación por conjuntos
                            tr
                                th Lenguaje
                                th Notación por conjuntos
                        tbody
                            tr(v-for="g in lexicalGroups" :key="g.type")
                                td.font-semibold {{ g.name }}
                                td.font-mono(:class="getTokenClass(g.type)+'-color'") {{ g.lexemes.join(', ') }}
                                td.font-mono.text-gray-600 {{ g.regex }}
                                td.font-mono {{ g.language }}
                                td.font-mono {{ g.sets }}
                            tr(v-if="!lexicalGroups.length")
                                td.text-center.text-gray-500(colspan="5") Sin tokens para mostrar.
            TopLevelCardHeader
                p.font-bold 2.1.1 Máquinas abstractas
                small.text-gray-500(v-if="selectedToken")
                    | Conversión AFND → AFD del token
                    strong.ml-1 {{ tokenTypeToString(selectedToken.type) }}
                    | &nbsp;(lexema&nbsp;
                    code.font-mono(:class="getTokenClass(selectedToken.type)+'-color'") {{ lexemeOf(selectedToken) }}
                    | ). Selecciona otro lexema en la tabla para cambiarlo.
                .flex.flex-col.gap-3.mt-3(class="lg:flex-row lg:items-center" v-if="conversion")
                    .overflow-x-auto.min-w-0.flex-1
                        table.report-table.report-yellow.machines-table.w-full.text-sm
                            thead
                                tr
                                    th.machine-corner
                                    th AFND
                                    th.machine-arrow-col Conversión
                                    th AFD
                            tbody
                                tr
                                    th.machine-label Gráfico
                                    td
                                        AutomatonViewer(:automaton="conversion.nfa")
                                    td.machine-arrow(rowspan="2" aria-label="Conversión de AFND a AFD") →
                                    td
                                        AutomatonViewer(:automaton="conversion.dfa")
                                tr
                                    th.machine-label Tabla
                                    td.align-top
                                        table.transition-table.font-mono
                                            thead
                                                tr
                                                    th δ
                                                    th(v-for="s in conversion.nfaSymbols" :key="s") {{ s }}
                                            tbody
                                                tr(v-for="r in conversion.nfaTable" :key="r.state")
                                                    td.font-semibold {{ (r.start ? '→' : '') + (r.accepting ? '*' : '') + r.state }}
                                                    td(v-for="(c, k) in r.cells" :key="k") {{ c }}
                                    td.align-top
                                        table.transition-table.font-mono
                                            thead
                                                tr
                                                    th δ
                                                    th Subconjunto
                                                    th(v-for="s in conversion.dfaSymbols" :key="s") {{ s }}
                                            tbody
                                                tr(v-for="r in conversion.dfaTable" :key="r.state")
                                                    td.font-semibold {{ (r.start ? '→' : '') + (r.accepting ? '*' : '') + r.state }}
                                                    td.text-gray-600 {{ r.subset }}
                                                    td(v-for="(c, k) in r.cells" :key="k") {{ c }}
                        small.block.text-gray-500.mt-2 → estado inicial · * estado de aceptación · ∅ sin transición
                    .jflap-note.font-bold.text-center.shrink-0 Validar en JFLAP
                p.mt-3.text-sm.text-gray-500(v-else) Sin tokens para mostrar.
            TopLevelCardHeader
                p.font-bold Autómatas Finitos
                template(v-if="selectedToken && selectedAutomaton && selectedTrace")
                    .flex.flex-wrap.items-center.gap-2.mt-3
                        span Lexema
                        code.font-mono.px-2.rounded.bg-gray-100(:class="getTokenClass(selectedToken.type)+'-color'") {{ lexemeOf(selectedToken) }}
                        span reconocido por el AFD de
                        strong {{ selectedAutomaton.name }}
                        span.px-2.rounded-full.text-xs.font-semibold.text-white(
                            :class="selectedTrace.accepted ? 'bg-green-600' : 'bg-red-600'"
                        ) {{ selectedTrace.accepted ? 'Aceptado' : 'Rechazado' }}
                    .flex.justify-center.mt-3
                        AutomatonViewer(:automaton="selectedAutomaton" :trace="selectedTrace")
                    .text-sm.font-mono.flex.flex-wrap.gap-x-4.gap-y-1.mt-2
                        span(v-for="(step, k) in selectedTrace.steps" :key="k")
                            | δ(q{{ step.from }}, '{{ step.char }}') = 
                            span(:class="step.to === null ? 'text-red-600' : 'text-blue-600'") {{ step.to === null ? '∅' : 'q' + step.to }}
                    small.block.text-gray-500.mt-2
                        | Estado inicial q{{ selectedAutomaton.start }} · Estados de aceptación: 
                        | {{ selectedAutomaton.accepting.map(s => 'q' + s).join(', ') }}
                p.font-semibold.mt-6 Autómatas de los tokens en la entrada
                .grid.gap-3.mt-3(class="md:grid-cols-2 lg:grid-cols-3")
                    .automaton-card.rounded-xl.p-3.cursor-pointer.transition(
                        v-for="u in usedTypes" :key="u.type"
                        :class="[selectedToken && selectedToken.type === u.type ? 'automaton-card-selected' : '', getAutomaton(u.type).states > 3 ? 'md:col-span-2 lg:col-span-3' : '']"
                        @click="selected = u.firstIndex"
                    )
                        .flex.items-center.justify-between
                            strong.text-sm {{ tokenTypeToString(u.type) }}
                            small.font-mono.text-gray-500 {{ TokenTypeToRegex(u.type) }}
                        AutomatonViewer.mt-2(:automaton="getAutomaton(u.type)")
            .p-3
                p.font-bold Analizador Sintáctico (Parser)
                ASTViewer.mt-3(v-if="ast" :ast="ast" :depth="0")
                p.mt-3.text-sm.text-gray-500(v-else-if="error")
                    | No se pudo construir el AST:
                    span.text-red-600.ml-1 {{ error.message }}
</template>

<style lang="scss" scoped>
.error-box {
    background: #fdecea;
    border: 1px solid #f5c2c0;
    color: #b71c1c;
}

.lexeme-table {
    border-collapse: collapse;

    th {
        text-align: left;
        font-weight: 600;
        padding: 6px 10px;
        border-bottom: 1px solid #dcdcdc;
        background: #fafafa;
    }

    td {
        padding: 6px 10px;
        border-bottom: 1px solid #f0f0f0;
    }

    tbody tr:hover {
        background: #f5f5f5;
    }

    .row-selected,
    .row-selected:hover {
        background: #e3f2fd;
    }
}

.report-table {
    border-collapse: collapse;

    th,
    td {
        border: 1px solid #bfbfbf;
        padding: 6px 10px;
        background: #fff;
        vertical-align: middle;
    }

    > thead th {
        font-weight: 700;
        text-align: center;
    }
}

.report-green > thead th {
    background: #e2efda;
}

.report-yellow > thead th,
.report-yellow .machine-label {
    background: #fff2cc;
}

.machines-table {
    .machine-corner {
        width: 90px;
    }

    .machine-label {
        font-weight: 700;
        text-align: center;
        width: 90px;
    }

    > tbody > tr > td {
        min-width: 260px;
    }

    .machine-arrow-col {
        width: 110px;
    }

    > tbody > tr > td.machine-arrow {
        min-width: 80px;
        text-align: center;
        font-size: 2.5rem;
        line-height: 1;
        color: #333;
    }
}

.transition-table {
    border-collapse: collapse;
    margin: 0 auto;

    th,
    td {
        border: 1px solid #dcdcdc;
        padding: 3px 8px;
        text-align: center;
        white-space: nowrap;
    }

    th {
        background: #fafafa;
        font-weight: 600;
    }
}

.jflap-note {
    padding: 0 12px;
}

.automaton-card {
    border: 1px solid #dcdcdc;

    &:hover {
        border-color: #999;
    }
}

.automaton-card-selected {
    border-color: #2196f3;
    box-shadow: 0 0 0 1px #2196f3;
}

textarea {
    resize: none;
}

.token-icon-bg {
    width: 35px;
    height: 35px;
}

.token-identifier {
    background-color: #4caf50;
}

.token-keyword {
    background-color: #2196f3;
}

.token-punctuation {
    background-color: #ff9800;
}

.token-identifier-color {
    color: #4caf50;
}

.token-keyword-color {
    color: #2196f3;
}

.token-punctuation-color {
    color: #ff9800;
}
</style>