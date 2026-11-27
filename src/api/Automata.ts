import Token, { TokenType, tokenTypeToString } from "./Token";

export interface Transition {
    from: number;
    to: number;
    label: string;
    test: (c: string) => boolean;
}

export interface Automaton {
    name: string;
    states: number;
    start: number;
    accepting: number[];
    transitions: Transition[];
}

export interface TraceStep {
    char: string;
    from: number;
    to: number | null;
}

export interface Trace {
    steps: TraceStep[];
    path: number[];
    accepted: boolean;
}

const isLetter = (c: string) => /[a-zA-Z_]/.test(c);
const isAlnum = (c: string) => /[a-zA-Z0-9_]/.test(c);
const isDigit = (c: string) => /[0-9]/.test(c);

// Lexemas fijos (palabras reservadas y símbolos) para cada tipo de token
const fixedLexemes: Partial<Record<TokenType, string>> = {
    [TokenType.Given]: "Given",
    [TokenType.Reject]: "Reject",
    [TokenType.Strict]: "Strict",
    [TokenType.Such]: "Such",

    [TokenType.LeftParen]: "(",
    [TokenType.RightParen]: ")",
    [TokenType.LeftBrace]: "{",
    [TokenType.RightBrace]: "}",
    [TokenType.Comma]: ",",
    [TokenType.Dot]: ".",
    [TokenType.Arrow]: "->",

    [TokenType.LessThan]: "<",
    [TokenType.GreaterThan]: ">",
    [TokenType.LessThanOrEqual]: "<=",
    [TokenType.GreaterThanOrEqual]: ">=",
    [TokenType.Equal]: "==",
    [TokenType.NotEqual]: "!=",

    [TokenType.Plus]: "+",
    [TokenType.Minus]: "-",
    [TokenType.Multiply]: "*",
    [TokenType.Divide]: "/",
};

function literalAutomaton(name: string, word: string): Automaton {
    const transitions: Transition[] = [...word].map((ch, i) => ({
        from: i,
        to: i + 1,
        label: ch,
        test: (c: string) => c === ch,
    }));

    return {
        name,
        states: word.length + 1,
        start: 0,
        accepting: [word.length],
        transitions,
    };
}

const cache = new Map<TokenType, Automaton>();

export function getAutomaton(type: TokenType): Automaton {
    const cached = cache.get(type);
    if (cached) return cached;

    const name = tokenTypeToString(type);
    let automaton: Automaton;

    const fixed = fixedLexemes[type];
    if (fixed !== undefined) {
        automaton = literalAutomaton(name, fixed);
    } else if (type === TokenType.Identifier) {
        automaton = {
            name,
            states: 2,
            start: 0,
            accepting: [1],
            transitions: [
                { from: 0, to: 1, label: "[a-zA-Z_]", test: isLetter },
                { from: 1, to: 1, label: "[a-zA-Z0-9_]", test: isAlnum },
            ],
        };
    } else if (type === TokenType.NumberLiteral) {
        automaton = {
            name,
            states: 4,
            start: 0,
            accepting: [1, 3],
            transitions: [
                { from: 0, to: 1, label: "[0-9]", test: isDigit },
                { from: 1, to: 1, label: "[0-9]", test: isDigit },
                { from: 1, to: 2, label: ".", test: (c) => c === "." },
                { from: 2, to: 3, label: "[0-9]", test: isDigit },
                { from: 3, to: 3, label: "[0-9]", test: isDigit },
            ],
        };
    } else if (type === TokenType.StringLiteral) {
        automaton = {
            name,
            states: 3,
            start: 0,
            accepting: [2],
            transitions: [
                { from: 0, to: 1, label: '"', test: (c) => c === '"' },
                { from: 1, to: 1, label: '[^"]', test: (c) => c !== '"' },
                { from: 1, to: 2, label: '"', test: (c) => c === '"' },
            ],
        };
    } else {
        throw new Error(`No automaton defined for token type ${TokenType[type]}`);
    }

    cache.set(type, automaton);
    return automaton;
}

// El lexer guarda los strings sin comillas; el autómata las consume.
export function lexemeOf(token: Token): string {
    return token.type === TokenType.StringLiteral ? `"${token.value}"` : token.value;
}

export function simulate(automaton: Automaton, input: string): Trace {
    let state = automaton.start;
    const path = [state];
    const steps: TraceStep[] = [];

    for (const ch of input) {
        const t = automaton.transitions.find((t) => t.from === state && t.test(ch));
        if (!t) {
            steps.push({ char: ch, from: state, to: null });
            return { steps, path, accepted: false };
        }
        steps.push({ char: ch, from: state, to: t.to });
        state = t.to;
        path.push(state);
    }

    return { steps, path, accepted: automaton.accepting.includes(state) };
}
