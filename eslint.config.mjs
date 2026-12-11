import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'fonts/**/*', 'images/**/*', 'music/**/*', 'css/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
