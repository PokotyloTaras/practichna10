const fs = require('fs');

class Node {
  constructor(symbol, weight, left = null, right = null) {
    this.symbol = symbol;
    this.weight = weight;
    this.left = left;
    this.right = right;
  }
  isLeaf() {
    return this.left === null && this.right === null;
  }
}

function countFrequencies(text) {
  const freq = new Map();
  for (const ch of text) {
    freq.set(ch, (freq.get(ch) || 0) + 1);
  }
  return freq;
}

function buildHuffmanTree(freq) {
  let nodes = [];
  for (const [symbol, count] of freq) {
    nodes.push(new Node(symbol, count));
  }

  if (nodes.length === 0) return null;
  if (nodes.length === 1) return nodes[0];

  while (nodes.length > 1) {
    nodes.sort((a, b) => a.weight - b.weight); 
    const a = nodes.shift();
    const b = nodes.shift();
    nodes.push(new Node(null, a.weight + b.weight, a, b));
  }
  return nodes[0];
}

function buildCodeTable(root) {
  const table = new Map();
  if (!root) return table;

  (function walk(node, prefix) {
    if (node.isLeaf()) {
      table.set(node.symbol, prefix || '0');
      return;
    }
    walk(node.left, prefix + '0');
    walk(node.right, prefix + '1');
  })(root, '');

  return table;
}

function encode(text, codeTable) {
  let bits = '';
  for (const ch of text) {
    bits += codeTable.get(ch);
  }
  return bits;
}

function decode(bits, root) {
  if (root.isLeaf()) {
    return root.symbol.repeat(bits.length);
  }

  let result = '';
  let node = root;
  for (const bit of bits) {
    node = bit === '0' ? node.left : node.right;
    if (node.isLeaf()) {
      result += node.symbol;
      node = root;
    }
  }
  return result;
}

function compareWithUniform(text, freq, huffmanBits) {
  const uniformBitsPerSymbol = Math.max(1, Math.ceil(Math.log2(freq.size)));
  const uniformLength = text.length * uniformBitsPerSymbol;
  return {
    symbolsInText: text.length,
    alphabetSize: freq.size,
    uniformBitsPerSymbol,
    uniformLength,
    huffmanLength: huffmanBits.length,
    savedBits: uniformLength - huffmanBits.length,
  };
}

function runDemo(text) {
  const freq = countFrequencies(text);
  const root = buildHuffmanTree(freq);
  const codeTable = buildCodeTable(root);
  const bits = encode(text, codeTable);
  const restored = decode(bits, root);

  console.log(`Фраза: "${text}"`);
  console.log('\nТаблиця кодів:');
  const rows = [...codeTable].map(([symbol, code]) => ({
    Символ: symbol,
    Частота: freq.get(symbol),
    Код: code,
  }));
  console.table(rows);

  console.log(`Закодована фраза: ${bits}`);
  console.log(`Декодована фраза: "${restored}"`);
  console.log(`Коректність: ${restored === text ? 'OK' : 'ПОМИЛКА'}`);

  const cmp = compareWithUniform(text, freq, bits);
  console.log('\nПорівняння з рівномірним кодом:');
  console.table([
    {
      'Символів у фразі': cmp.symbolsInText,
      'Розмір алфавіту': cmp.alphabetSize,
      'Біт на символ (рівномірний)': cmp.uniformBitsPerSymbol,
      'Довжина, рівномірний код (біт)': cmp.uniformLength,
      'Довжина, код Хаффмана (біт)': cmp.huffmanLength,
      'Економія (біт)': cmp.savedBits,
    },
  ]);
  return { bits, codeTable, root };
}

function packBits(bits) {
  const buf = Buffer.alloc(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      buf[i >> 3] |= 1 << (7 - (i & 7));
    }
  }
  return buf;
}

function unpackBits(buf, bitLength) {
  let bits = '';
  for (let i = 0; i < buf.length; i++) {
    bits += buf[i].toString(2).padStart(8, '0');
  }
  return bits.slice(0, bitLength);
}

function compressFile(inputPath, outputPath) {
  const text = fs.readFileSync(inputPath, 'utf8');
  const freq = countFrequencies(text);
  const root = buildHuffmanTree(freq);
  const codeTable = buildCodeTable(root);
  const bits = encode(text, codeTable);

  const header = Buffer.from(
    JSON.stringify({
      freq: [...freq],
      bitLength: bits.length,
    }),
    'utf8'
  );
  const lengthPrefix = Buffer.alloc(4);
  lengthPrefix.writeUInt32BE(header.length, 0);

  fs.writeFileSync(outputPath, Buffer.concat([lengthPrefix, header, packBits(bits)]));

  const originalSize = fs.statSync(inputPath).size;
  const compressedSize = fs.statSync(outputPath).size;
  console.log(`Стиснуто: ${originalSize} -> ${compressedSize} байт ` +
    `(${((compressedSize / originalSize) * 100).toFixed(1)}%)`);
}

function decompressFile(inputPath, outputPath) {
  if (!inputPath || !outputPath) {
    console.error('Використання: node huffman.js decompress <файл.huf> <результат.txt>');
    return;
  }
  if (!fs.existsSync(inputPath)) {
    console.error(`Файл "${inputPath}" не знайдено. Спочатку виконайте compress.`);
    return;
  }

  const data = fs.readFileSync(inputPath);
  const headerLength = data.readUInt32BE(0);
  const header = JSON.parse(data.subarray(4, 4 + headerLength).toString('utf8'));
  const payload = data.subarray(4 + headerLength);

  const freq = new Map(header.freq);
  let text = '';
  if (freq.size > 0) {
    const root = buildHuffmanTree(freq);
    const bits = unpackBits(payload, header.bitLength);
    text = decode(bits, root);
  }

  fs.writeFileSync(outputPath, text, 'utf8');
  console.log(`Розпаковано у файл: ${outputPath}`);
}

const [, , command, arg1, arg2] = process.argv;

if (command === 'compress') {
  compressFile(arg1, arg2);
} else if (command === 'decompress') {
  decompressFile(arg1, arg2);
} else {
  runDemo(`pups`);
}
