import path from 'node:path';
export default function viewEngine(app) {
  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '../views'));
}
