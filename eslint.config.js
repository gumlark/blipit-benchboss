import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config({ignores:['**/dist/**']},js.configs.recommended,...ts.configs.recommended,{files:['packages/engine/**/*.ts','packages/league/**/*.ts'],rules:{'no-restricted-properties':['error',{object:'Math',property:'random'},{object:'Date',property:'now'}],'no-restricted-imports':['error','react','three']}})
