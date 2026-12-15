import { categoryBadgeColors } from '@/modules/categories/colors';
import styles from './index.module.css';

/**
 * A category name as a tag in its own color (the color chosen in Categorias):
 * a light tint behind, the color darkened enough to read on it. No color (or
 * "Sem categoria") shows a neutral tag.
 */
export function CategoryBadge({ name, color }: { name: string; color?: string | null }) {
    const colors = color ? categoryBadgeColors(color) : null;
    return (
        <span
            className={styles.badge}
            style={colors ? { backgroundColor: colors.background, color: colors.text } : undefined}
        >
            {name}
        </span>
    );
}
