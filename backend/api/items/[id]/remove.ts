import { removeItem } from '../../../lib/routes.js';
import { vercelHandler } from '../../../lib/vercel.js';

export default vercelHandler({ POST: removeItem });
