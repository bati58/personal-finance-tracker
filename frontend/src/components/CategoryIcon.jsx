import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CarFront,
  Coffee,
  Film,
  HeartPulse,
  House,
  Laptop,
  Plane,
  ShoppingBag,
  ShoppingBasket,
  Utensils,
  Zap
} from 'lucide-react';

const categories = new Map([
  ['groceries', [ShoppingBasket, 'green']],
  ['utilities', [Zap, 'gold']],
  ['dining', [Utensils, 'orange']],
  ['transport', [CarFront, 'blue']],
  ['shopping', [ShoppingBag, 'purple']],
  ['freelance', [Laptop, 'green']],
  ['salary', [BriefcaseBusiness, 'green']],
  ['coffee', [Coffee, 'orange']],
  ['housing', [House, 'blue']],
  ['education', [BookOpen, 'gold']],
  ['health', [HeartPulse, 'rose']],
  ['leisure', [Film, 'purple']],
  ['travel', [Plane, 'blue']]
]);

export default function CategoryIcon({ category, income }) {
  const [Icon, tone] =
    categories.get(category?.trim().toLowerCase()) ||
    (income ? [ArrowDownLeft, 'green'] : [ArrowUpRight, 'slate']);
  return (
    <span aria-hidden="true" className={`badge tone-${tone}`}>
      <Icon size={18} />
    </span>
  );
}
