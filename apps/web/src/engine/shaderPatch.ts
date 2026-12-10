import type { WebGLProgramParametersWithUniforms } from 'three';

type Stage = 'vertexShader' | 'fragmentShader';

/**
 * Replaces a built-in shader chunk. A missing token is reported loudly instead of silently
 * dropping an effect, which is what happens when a three.js upgrade renames a chunk.
 */
export function replaceChunk(shader: WebGLProgramParametersWithUniforms, stage: Stage, token: string, code: string): void {
  if (!shader[stage].includes(token)) {
    console.error(`Shader patch failed: "${token}" not found in ${stage}.`);
    return;
  }
  shader[stage] = shader[stage].replace(token, () => code);
}

export const appendChunk = (shader: WebGLProgramParametersWithUniforms, stage: Stage, token: string, code: string): void =>
  replaceChunk(shader, stage, token, `${token}\n${code}`);

/**
 * GLSL that computes the instance-aware position of the current vertex or origin.
 * Ends with a newline: preprocessor directives must be alone on their line.
 */
export const instanced = (target: string, source: string): string => `
  vec4 ${target} = ${source};
  #ifdef USE_INSTANCING
    ${target} = instanceMatrix * ${target};
  #endif
`;
