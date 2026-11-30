// Datos de presentación para las secciones 2.1 (Análisis léxico) y 2.1.1 (Máquinas abstractas).
// Solo lee los tokens ya generados por el Lexer; no interviene en el análisis.
import Token, { TokenType, tokenTypeToString } from "./Token";
import TokenTypeToRegex from "./TokenTypeToRegex";
import type { Automaton, Transition } from "./Automata";
import { lexemeOf } from "./Automata";

export const EPSILON = "ε";

// ---------- 2.1 Análisis léxico ----------

export interface LexicalGroup {
    type: TokenType;
    name: string;
    lexemes: string[];
    regex: string;
    language: string;
    sets: string;
}

function uniqueChars(word: string): string[] {
    return [...new Set([...word])];
}

function languageAndSets(type: TokenType, lexeme: string): { language: string, sets: string } {
    switch (type) {
        case TokenType.Identifier:
            return {
                language: "L={a,…,z,A,…,Z,_}; D={0,1,2,3,4,5,6,7,8,9}",
                sets: "L(L ∪ D)*",
            };
        case TokenType.NumberLiteral:
            return {
                language: "D={0,1,2,3,4,5,6,7,8,9}",
                sets: "D⁺ ({.}D⁺ ∪ {ε})",
            };
        case TokenType.StringLiteral:
            return {
                language: 'C=Σ − {"}',
                sets: '{"} C* {"}',
            };
        default:
            return {
                language: `Σ={${uniqueChars(lexeme).join(",")}}`,
                sets: `{${lexeme}}`,
            };
    }
}

// Un agrupador por tipo de token, en orden de aparición, con sus lexemas distintos.
export function buildLexicalGroups(tokens: Token[]): LexicalGroup[] {
    const groups = new Map<TokenType, LexicalGroup>();

    for (const token of tokens) {
        const lexeme = lexemeOf(token);
        let group = groups.get(token.type);
        if (!group) {
            group = {
                type: token.type,
                name: tokenTypeToString(token.type),
                lexemes: [],
                regex: `${TokenTypeToRegex(token.type)}`,
                ...languageAndSets(token.type, lexeme),
            };
            groups.set(token.type, group);
        }
        if (!group.lexemes.includes(lexeme)) group.lexemes.push(lexeme);
    }

    return [...groups.values()];
}

// ---------- 2.1.1 Máquinas abstractas (AFND → AFD) ----------

export interface TableRow {
    state: string;
    subset?: string;
    start: boolean;
    accepting: boolean;
    cells: string[];
}

export interface Conversion {
    nfa: Automaton;
    dfa: Automaton;
    nfaSymbols: string[];
    dfaSymbols: string[];
    nfaTable: TableRow[];
    dfaTable: TableRow[];
}

const never = () => false;

function edge(from: number, to: number, label: string): Transition {
    return { from, to, label, test: never };
}

// AFND con transiciones ε para cada tipo de token (símbolos L, D, C según la tabla 2.1).
function buildNfa(type: TokenType, lexeme: string): Automaton {
    const name = tokenTypeToString(type);

    switch (type) {
        case TokenType.Identifier:
            return {
                name, states: 3, start: 0, accepting: [2],
                transitions: [
                    edge(0, 1, "L"),
                    edge(1, 1, "L"),
                    edge(1, 1, "D"),
                    edge(1, 2, EPSILON),
                ],
            };
        case TokenType.NumberLiteral:
            return {
                name, states: 5, start: 0, accepting: [4],
                transitions: [
                    edge(0, 1, "D"),
                    edge(1, 1, "D"),
                    edge(1, 2, "."),
                    edge(2, 3, "D"),
                    edge(3, 3, "D"),
                    edge(1, 4, EPSILON),
                    edge(3, 4, EPSILON),
                ],
            };
        case TokenType.StringLiteral:
            return {
                name, states: 4, start: 0, accepting: [3],
                transitions: [
                    edge(0, 1, '"'),
                    edge(1, 1, "C"),
                    edge(1, 2, '"'),
                    edge(2, 3, EPSILON),
                ],
            };
        default: {
            const chars = [...lexeme];
            return {
                name, states: chars.length + 2, start: 0, accepting: [chars.length + 1],
                transitions: [
                    edge(0, 1, EPSILON),
                    ...chars.map((ch, i) => edge(i + 1, i + 2, ch)),
                ],
            };
        }
    }
}

function symbolsOf(automaton: Automaton): string[] {
    return [...new Set(automaton.transitions.map(t => t.label).filter(l => l !== EPSILON))];
}

function closure(nfa: Automaton, states: number[]): number[] {
    const result = new Set(states);
    const stack = [...states];
    while (stack.length) {
        const s = stack.pop()!;
        for (const t of nfa.transitions) {
            if (t.from === s && t.label === EPSILON && !result.has(t.to)) {
                result.add(t.to);
                stack.push(t.to);
            }
        }
    }
    return [...result].sort((a, b) => a - b);
}

function move(nfa: Automaton, states: number[], symbol: string): number[] {
    const result = new Set<number>();
    for (const t of nfa.transitions) {
        if (states.includes(t.from) && t.label === symbol) result.add(t.to);
    }
    return [...result];
}

const setLabel = (states: number[]) => states.length ? `{${states.map(s => "q" + s).join(",")}}` : "∅";

// Construcción de subconjuntos.
export function buildConversion(type: TokenType, lexeme: string): Conversion {
    const nfa = buildNfa(type, lexeme);
    const symbols = symbolsOf(nfa);

    const subsets: number[][] = [closure(nfa, [nfa.start])];
    const keyOf = (s: number[]) => s.join(",");
    const index = new Map<string, number>([[keyOf(subsets[0]), 0]]);
    const dfaTransitions: Transition[] = [];
    const dfaCells: string[][] = [];

    for (let i = 0; i < subsets.length; i++) {
        const row: string[] = [];
        for (const symbol of symbols) {
            const target = closure(nfa, move(nfa, subsets[i], symbol));
            if (!target.length) { row.push("∅"); continue; }
            const key = keyOf(target);
            if (!index.has(key)) {
                index.set(key, subsets.length);
                subsets.push(target);
            }
            const to = index.get(key)!;
            dfaTransitions.push(edge(i, to, symbol));
            row.push("q" + to);
        }
        dfaCells.push(row);
    }

    const dfa: Automaton = {
        name: nfa.name,
        states: subsets.length,
        start: 0,
        accepting: subsets
            .map((s, i) => s.some(q => nfa.accepting.includes(q)) ? i : -1)
            .filter(i => i >= 0),
        transitions: dfaTransitions,
    };

    const nfaSymbols = [...symbols, EPSILON];
    const nfaTable: TableRow[] = Array.from({ length: nfa.states }, (_, q) => ({
        state: "q" + q,
        start: q === nfa.start,
        accepting: nfa.accepting.includes(q),
        cells: nfaSymbols.map(sym => setLabel(
            nfa.transitions.filter(t => t.from === q && t.label === sym).map(t => t.to)
        )),
    }));

    const dfaTable: TableRow[] = subsets.map((subset, i) => ({
        state: "q" + i,
        subset: setLabel(subset),
        start: i === dfa.start,
        accepting: dfa.accepting.includes(i),
        cells: dfaCells[i],
    }));

    return { nfa, dfa, nfaSymbols, dfaSymbols: symbols, nfaTable, dfaTable };
}
