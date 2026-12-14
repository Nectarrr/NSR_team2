export const domainModules = ['inventory','case-lifecycle','dispatch','signal-contract','signals','coordination-rules','mission',
  'planner','coordination-adapters','coordination','exercises','changes'];
export const stripImports = source => source.replace(/^import .*?;\n/gm,'');
