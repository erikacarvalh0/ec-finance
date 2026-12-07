import styles from './index.module.css';
import { PageHeader } from '@/components/page-header';

export function SettingsHeader() {
    return (
        <div className={styles.header}>
            <PageHeader
                title="Configurações"
                description="Gerencie seus dados, preferências e a personalização do sistema."
            />
        </div>
    );
}
