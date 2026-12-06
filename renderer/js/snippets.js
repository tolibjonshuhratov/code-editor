// Kod shablonlari (snippets) va zaxira autocomplete (LSP ishlamasa ham ishlaydi)
window.UZ = window.UZ || {};

UZ.SNIPPETS = {
  python: {
    'def': ['def ${1:nom}(${2}):\n\t${0:pass}', 'Funksiya'],
    'class': ['class ${1:Nom}:\n\tdef __init__(self${2}):\n\t\t${0:pass}', 'Klass'],
    'if': ['if ${1:shart}:\n\t${0:pass}', 'if'],
    'ifelse': ['if ${1:shart}:\n\t${2:pass}\nelse:\n\t${0:pass}', 'if / else'],
    'elif': ['elif ${1:shart}:\n\t${0:pass}', 'elif'],
    'for': ['for ${1:i} in ${2:range(${3:10})}:\n\t${0:pass}', 'for sikli'],
    'fori': ['for ${1:i} in range(${2:len(${3:royxat})}):\n\t${0:pass}', 'for indeks bilan'],
    'while': ['while ${1:True}:\n\t${0:pass}', 'while sikli'],
    'try': ['try:\n\t${1:pass}\nexcept ${2:Exception} as ${3:e}:\n\t${0:print(e)}', 'try / except'],
    'with': ['with open(${1:"fayl.txt"}, ${2:"r"}, encoding="utf-8") as ${3:f}:\n\t${0:data = f.read()}', 'Faylni ochish'],
    'main': ['def main():\n\t${0:pass}\n\n\nif __name__ == "__main__":\n\tmain()', 'if __name__ == "__main__"'],
    'ifmain': ['if __name__ == "__main__":\n\t${0:main()}', 'if __name__ == "__main__"'],
    'lambda': ['lambda ${1:x}: ${0:x}', 'lambda'],
    'lc': ['[${1:x} for ${2:x} in ${3:royxat}]', 'List comprehension'],
    'async': ['async def ${1:nom}(${2}):\n\t${0:pass}', 'Async funksiya'],
    'input': ['${1:x} = input("${2:Kiriting: }")', 'input()'],
    'inputint': ['${1:x} = int(input("${2:Son kiriting: }"))', 'int(input())'],
    'fprint': ['print(f"${1:{${2:x}\\}}")', 'f-string print'],
    'flask': ['from flask import Flask\n\napp = Flask(__name__)\n\n\n@app.route("/")\ndef index():\n\treturn "${1:Salom dunyo!}"\n\n\nif __name__ == "__main__":\n\tapp.run(debug=True)', 'Flask ilova'],
    'aiogram': ['import asyncio\nfrom aiogram import Bot, Dispatcher\nfrom aiogram.filters import CommandStart\nfrom aiogram.types import Message\n\nTOKEN = "${1:BOT_TOKEN}"\ndp = Dispatcher()\n\n\n@dp.message(CommandStart())\nasync def start(message: Message):\n\tawait message.answer("Salom, {}!".format(message.from_user.full_name))\n\n\n@dp.message()\nasync def echo(message: Message):\n\tawait message.send_copy(chat_id=message.chat.id)\n\n\nasync def main():\n\tbot = Bot(TOKEN)\n\tawait dp.start_polling(bot)\n\n\nif __name__ == "__main__":\n\tasyncio.run(main())', 'Telegram bot (aiogram 3)'],
    'tk': ['import tkinter as tk\n\nroot = tk.Tk()\nroot.title("${1:Oyna}")\nroot.geometry("${2:400x300}")\n\ntk.Label(root, text="${3:Salom!}", font=("Arial", 18)).pack(pady=20)\n\nroot.mainloop()', 'Tkinter oyna'],
    'pygame': ['import pygame\n\npygame.init()\nscreen = pygame.display.set_mode((${1:800}, ${2:600}))\nclock = pygame.time.Clock()\nrunning = True\n\nwhile running:\n\tfor event in pygame.event.get():\n\t\tif event.type == pygame.QUIT:\n\t\t\trunning = False\n\tscreen.fill((${3:30, 30, 40}))\n\t${0}\n\tpygame.display.flip()\n\tclock.tick(60)\n\npygame.quit()', 'Pygame o\'yin'],
  },
  javascript: {
    'log': ['console.log(${1});', 'console.log'],
    'clg': ['console.log(${1});', 'console.log'],
    'fn': ['function ${1:nom}(${2}) {\n\t${0}\n}', 'Funksiya'],
    'afn': ['const ${1:nom} = (${2}) => {\n\t${0}\n};', 'Arrow funksiya'],
    'asfn': ['async function ${1:nom}(${2}) {\n\t${0}\n}', 'Async funksiya'],
    'for': ['for (let ${1:i} = 0; ${1:i} < ${2:arr}.length; ${1:i}++) {\n\t${0}\n}', 'for sikli'],
    'forof': ['for (const ${1:item} of ${2:arr}) {\n\t${0}\n}', 'for...of'],
    'forin': ['for (const ${1:key} in ${2:obj}) {\n\t${0}\n}', 'for...in'],
    'foreach': ['${1:arr}.forEach((${2:item}) => {\n\t${0}\n});', 'forEach'],
    'map': ['${1:arr}.map((${2:item}) => ${0})', 'map'],
    'if': ['if (${1:shart}) {\n\t${0}\n}', 'if'],
    'ife': ['if (${1:shart}) {\n\t${2}\n} else {\n\t${0}\n}', 'if / else'],
    'try': ['try {\n\t${1}\n} catch (${2:err}) {\n\t${0:console.error(err);}\n}', 'try / catch'],
    'class': ['class ${1:Nom} {\n\tconstructor(${2}) {\n\t\t${0}\n\t}\n}', 'Klass'],
    'fetch': ['const res = await fetch("${1:https://api.example.com}");\nconst data = await res.json();\n${0:console.log(data);}', 'fetch API'],
    'qs': ['document.querySelector("${1}")', 'querySelector'],
    'ael': ['${1:el}.addEventListener("${2:click}", (${3:e}) => {\n\t${0}\n});', 'addEventListener'],
    'imp': ['import ${2:nom} from "${1:modul}";', 'import'],
    'req': ['const ${2:nom} = require("${1:modul}");', 'require'],
    'express': ['const express = require("express");\nconst app = express();\nconst PORT = ${1:3000};\n\napp.get("/", (req, res) => {\n\tres.send("${2:Salom dunyo!}");\n});\n\napp.listen(PORT, () => console.log(`Server: http://localhost:\\${PORT}`));', 'Express server'],
    'timeout': ['setTimeout(() => {\n\t${0}\n}, ${1:1000});', 'setTimeout'],
  },
  html: {
    'html5': ['<!DOCTYPE html>\n<html lang="${1:uz}">\n<head>\n\t<meta charset="UTF-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1.0">\n\t<title>${2:Sahifa}</title>\n\t<link rel="stylesheet" href="${3:style.css}">\n</head>\n<body>\n\t${0}\n\t<script src="${4:script.js}"></script>\n</body>\n</html>', 'HTML5 shablon (yoki ! yozing)'],
    'link:css': ['<link rel="stylesheet" href="${1:style.css}">', 'CSS ulash'],
    'script:src': ['<script src="${1:script.js}"></script>', 'JS ulash'],
    'bootstrap': ['<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">', 'Bootstrap CSS (CDN)'],
    'tailwind': ['<script src="https://cdn.tailwindcss.com"></script>', 'Tailwind CSS (CDN)'],
  },
  css: {
    'flexc': ['display: flex;\njustify-content: center;\nalign-items: center;', 'Flex markazlash'],
    'grid': ['display: grid;\ngrid-template-columns: repeat(${1:3}, 1fr);\ngap: ${2:16px};', 'Grid'],
    'media': ['@media (max-width: ${1:768px}) {\n\t${0}\n}', 'Media query'],
    'reset': ['* {\n\tmargin: 0;\n\tpadding: 0;\n\tbox-sizing: border-box;\n}', 'CSS reset'],
    'keyframes': ['@keyframes ${1:nom} {\n\tfrom { ${2} }\n\tto { ${0} }\n}', 'Animatsiya'],
    'root': [':root {\n\t--${1:asosiy}: ${2:#3b82f6};\n}', 'CSS o\'zgaruvchilar'],
  },
  php: {
    'php': ['<?php\n\n${0}\n', '<?php'],
    'echo': ['echo ${1:"Salom"};', 'echo'],
    'fn': ['function ${1:nom}(${2}) {\n\t${0}\n}', 'Funksiya'],
    'foreach': ['foreach ($${1:arr} as $${2:item}) {\n\t${0}\n}', 'foreach'],
    'for': ['for ($${1:i} = 0; $${1:i} < ${2:10}; $${1:i}++) {\n\t${0}\n}', 'for'],
    'if': ['if (${1:shart}) {\n\t${0}\n}', 'if'],
    'class': ['class ${1:Nom}\n{\n\tpublic function __construct(${2})\n\t{\n\t\t${0}\n\t}\n}', 'Klass'],
    'pdo': ['$pdo = new PDO("mysql:host=${1:localhost};dbname=${2:db};charset=utf8mb4", "${3:root}", "${4}");\n$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);', 'PDO ulanish'],
    'vd': ['var_dump(${1});', 'var_dump'],
  },
  java: {
    'main': ['public class ${1:Main} {\n\tpublic static void main(String[] args) {\n\t\t${0}\n\t}\n}', 'Main klass'],
    'psvm': ['public static void main(String[] args) {\n\t${0}\n}', 'main metod'],
    'sout': ['System.out.println(${1});', 'System.out.println'],
    'fori': ['for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}', 'for'],
    'scanner': ['Scanner ${1:sc} = new Scanner(System.in);', 'Scanner'],
  },
  c: {
    'main': ['#include <stdio.h>\n\nint main() {\n\t${0}\n\treturn 0;\n}', 'main'],
    'printf': ['printf("${1:%d}\\n"${2});', 'printf'],
    'scanf': ['scanf("${1:%d}", &${2:x});', 'scanf'],
    'for': ['for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}', 'for'],
  },
  cpp: {
    'main': ['#include <iostream>\nusing namespace std;\n\nint main() {\n\t${0}\n\treturn 0;\n}', 'main'],
    'cout': ['cout << ${1} << endl;', 'cout'],
    'cin': ['cin >> ${1};', 'cin'],
    'for': ['for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}', 'for'],
    'vec': ['vector<${1:int}> ${2:v};', 'vector'],
  },
  go: {
    'main': ['package main\n\nimport "fmt"\n\nfunc main() {\n\t${0}\n}', 'main'],
    'fp': ['fmt.Println(${1})', 'fmt.Println'],
    'func': ['func ${1:nom}(${2}) ${3}{\n\t${0}\n}', 'func'],
    'iferr': ['if err != nil {\n\t${0:return err}\n}', 'if err != nil'],
  },
  rust: {
    'main': ['fn main() {\n\t${0}\n}', 'main'],
    'pln': ['println!("${1:{\\}}", ${2});', 'println!'],
    'fn': ['fn ${1:nom}(${2}) ${3:-> ${4:()} }{\n\t${0}\n}', 'fn'],
  },
  csharp: {
    'cw': ['Console.WriteLine(${1});', 'Console.WriteLine'],
    'main': ['static void Main(string[] args)\n{\n\t${0}\n}', 'Main'],
  },
};
UZ.SNIPPETS.typescript = UZ.SNIPPETS.javascript;
UZ.SNIPPETS.scss = UZ.SNIPPETS.css;
UZ.SNIPPETS.less = UZ.SNIPPETS.css;
UZ.SNIPPETS.kotlin = { 'main': ['fun main() {\n\t${0}\n}', 'main'], 'pl': ['println(${1})', 'println'] };
UZ.SNIPPETS.dart = { 'main': ['void main() {\n\t${0}\n}', 'main'], 'pr': ['print(${1});', 'print'] };
UZ.SNIPPETS.ruby = { 'def': ['def ${1:nom}\n\t${0}\nend', 'def'], 'puts': ['puts ${1}', 'puts'] };

// Python: kalit so'zlar va o'rnatilgan funksiyalar (pyright ishlamasa zaxira)
UZ.PY_KEYWORDS = 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' ');
UZ.PY_BUILTINS = {
  print: 'print(*values, sep=" ", end="\\n")', input: 'input(prompt="") -> str', len: 'len(obj) -> int', range: 'range(start, stop, step)',
  int: 'int(x) -> int', float: 'float(x) -> float', str: 'str(obj) -> str', bool: 'bool(x)', list: 'list(iterable)', dict: 'dict(**kwargs)',
  set: 'set(iterable)', tuple: 'tuple(iterable)', type: 'type(obj)', isinstance: 'isinstance(obj, cls)', abs: 'abs(x)', sum: 'sum(iterable)',
  min: 'min(iterable)', max: 'max(iterable)', sorted: 'sorted(iterable, key=None, reverse=False)', reversed: 'reversed(seq)',
  enumerate: 'enumerate(iterable, start=0)', zip: 'zip(*iterables)', map: 'map(func, iterable)', filter: 'filter(func, iterable)',
  open: 'open(file, mode="r", encoding=None)', round: 'round(number, ndigits)', pow: 'pow(base, exp)', divmod: 'divmod(a, b)',
  any: 'any(iterable)', all: 'all(iterable)', chr: 'chr(i)', ord: 'ord(c)', hex: 'hex(x)', bin: 'bin(x)', oct: 'oct(x)',
  id: 'id(obj)', hash: 'hash(obj)', dir: 'dir(obj)', help: 'help(obj)', vars: 'vars(obj)', getattr: 'getattr(obj, name)',
  setattr: 'setattr(obj, name, value)', hasattr: 'hasattr(obj, name)', super: 'super()', format: 'format(value, spec)',
  iter: 'iter(obj)', next: 'next(iterator)', exit: 'exit()', eval: 'eval(expr)', exec: 'exec(code)', callable: 'callable(obj)',
  property: '@property', staticmethod: '@staticmethod', classmethod: '@classmethod', Exception: 'Exception', ValueError: 'ValueError',
  TypeError: 'TypeError', KeyError: 'KeyError', IndexError: 'IndexError', ZeroDivisionError: 'ZeroDivisionError',
};

UZ.registerCompletions = (monaco) => {
  const K = monaco.languages.CompletionItemKind;
  const Rule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

  const langs = Object.keys(UZ.SNIPPETS);
  for (const lang of langs) {
    monaco.languages.registerCompletionItemProvider(lang, {
      provideCompletionItems(model, position) {
        const w = model.getWordUntilPosition(position);
        const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
        const suggestions = Object.entries(UZ.SNIPPETS[lang]).map(([label, [body, doc]]) => ({
          label, kind: K.Snippet, insertText: body, insertTextRules: Rule, range,
          detail: '✦ ' + doc, documentation: { value: '```' + lang + '\n' + body.replace(/\$\{\d+:?([^}]*)\}/g, '$1').replace(/\$\d/g, '') + '\n```' },
          sortText: '~' + label,
        }));
        // Python uchun zaxira (pyright ishlamayotgan bo'lsa)
        if (lang === 'python' && !(UZ.lsp && UZ.lsp.isReady('python'))) {
          for (const kw of UZ.PY_KEYWORDS) suggestions.push({ label: kw, kind: K.Keyword, insertText: kw, range, sortText: '1' + kw });
          for (const [fn, sig] of Object.entries(UZ.PY_BUILTINS)) {
            const isCls = /^[A-Z]/.test(fn) || fn.startsWith('@') || ['property', 'staticmethod', 'classmethod'].includes(fn);
            suggestions.push({
              label: fn, kind: isCls ? K.Class : K.Function, range, detail: sig, sortText: '0' + fn,
              insertText: isCls ? fn : fn + '($0)', insertTextRules: Rule,
              command: isCls ? undefined : { id: 'editor.action.triggerParameterHints' },
            });
          }
        }
        return { suggestions };
      },
    });
  }
};
