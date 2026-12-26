import { me } from '../lib/routes.js';
import { vercelHandler } from '../lib/vercel.js';

export default vercelHandler({ GET: me });
