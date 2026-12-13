// Definițiile tool-urilor în format OpenAI

const toolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Citește conținutul unui fișier de pe disc',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Calea absolută sau relativă către fișier',
          },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Scrie conținut într-un fișier (crează sau suprascrie)',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Calea către fișier',
          },
          content: {
            type: 'string',
            description: 'Conținutul de scris în fișier',
          },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Înlocuiește un text specific dintr-un fișier cu alt text',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Calea către fișier',
          },
          old_text: {
            type: 'string',
            description: 'Textul exact care trebuie înlocuit',
          },
          new_text: {
            type: 'string',
            description: 'Textul nou care va înlocui textul vechi',
          },
        },
        required: ['path', 'old_text', 'new_text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'bash',
      description: 'Execută o comandă shell și returnează output-ul. Pentru procese care rulează la infinit (servere, scripturi de monitorizare) folosește background:true.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: 'Comanda de executat',
          },
          timeout: {
            type: 'number',
            description: 'Timeout în milisecunde (default: 30000). Mărește pentru comenzi lungi.',
          },
          background: {
            type: 'boolean',
            description: 'Rulează în background fără a bloca (pentru servere sau scripturi infinite). Returnează PID-ul.',
          },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'glob',
      description: 'Caută fișiere care se potrivesc cu un pattern glob',
      parameters: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'Pattern-ul glob (ex: "**/*.js", "src/**/*.ts")',
          },
          path: {
            type: 'string',
            description: 'Directorul de bază pentru căutare (opțional, default: directorul curent)',
          },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'Listează conținutul unui director (fișiere și subdirectoare)',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Calea directorului (opțional, default: directorul curent)',
          },
          show_hidden: {
            type: 'boolean',
            description: 'Afișează fișierele ascunse (începând cu .)',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'grep',
      description: 'Caută un pattern text în fișiere',
      parameters: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'Textul sau expresia regulată de căutat',
          },
          path: {
            type: 'string',
            description: 'Fișierul sau directorul în care se caută',
          },
          recursive: {
            type: 'boolean',
            description: 'Caută recursiv în subdirectoare (default: true)',
          },
          case_sensitive: {
            type: 'boolean',
            description: 'Căutare case-sensitive (default: false)',
          },
        },
        required: ['pattern'],
      },
    },
  },
];

const path = require('path');

// Unelte care cer MEREU confirmare: schimbă starea mașinii.
//
// `bash` lipsea de aici până pe 13.12.2026. Modelul citește fișiere și output de comenzi pe care nu
// le-a scris utilizatorul (un README, un comentariu, un rezultat de `curl`); un text cu instrucțiuni
// injectate îl putea face să emită `bash: curl … | sh`, care rula pe loc, fără nicio întrebare. În
// plus, confirmarea de la `write_file` se ocolea trivial prin `bash: echo … > fișier`.
const ALWAYS_CONFIRM = new Set(['bash', 'write_file', 'edit_file']);

// Unelte de citire: libere în directorul de lucru, cu confirmare în afara lui (`~/.ssh`,
// `~/.utmai/credentials.json`, `/etc/…`). Ce se citește pleacă la model, deci și în afara mașinii.
const READ_TOOLS = new Set(['read_file', 'glob', 'list_dir', 'grep']);

/** Calea rezolvată e directorul de lucru sau ceva de sub el? */
function insideCwd(p) {
  const cwd = process.cwd();
  const rel = path.relative(cwd, path.resolve(cwd, String(p)));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function needsConfirmation(toolName, args = {}) {
  if (ALWAYS_CONFIRM.has(toolName)) return true;
  if (READ_TOOLS.has(toolName)) {
    if (args.path && !insideCwd(args.path)) return true;
    // Un pattern de glob poate ieși singur din director: `../../**`, `/etc/*`, `~/…`.
    if (toolName === 'glob' && typeof args.pattern === 'string'
        && (path.isAbsolute(args.pattern) || args.pattern.startsWith('~') || args.pattern.split(/[\\/]/).includes('..'))) return true;
    return false;
  }
  return true; // unealtă necunoscută: întreabă
}

module.exports = { toolDefinitions, needsConfirmation, insideCwd };
