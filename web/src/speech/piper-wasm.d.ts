// The espeak-ng phonemizer built for Piper (an Emscripten module factory, CommonJS).
declare module '@diffusionstudio/piper-wasm/build/piper_phonemize.js' {
  const createPiperPhonemize: (module: {
    print?: (line: string) => void;
    printErr?: (line: string) => void;
    locateFile?: (name: string) => string;
  }) => Promise<{ callMain(args: string[]): number }>;
  export default createPiperPhonemize;
}
