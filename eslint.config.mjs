import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'server/**/*', 'android-app/**/*', 'storage/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
