import styles from './index.module.css';

type ProgressBarProps = {
    label: string;
    detail: string;
    value: number;
    total: number;
    color: string;
};

export function ProgressBar({ label, detail, value, total, color }: ProgressBarProps) {
    const width = total > 0 ? Math.min(100, Math.max(0, value / total * 100)) : 0;

    return (
        <div className={styles['progress-bar']}>
            <div className={styles['progress-bar__legend']}>
                <span>{label}</span>
                <strong>{detail}</strong>
            </div>
            <div className={styles['progress-bar__track']} aria-hidden="true">
                <div
                    className={styles['progress-bar__fill']}
                    style={{ width: width + '%', backgroundColor: color }}
                />
            </div>
        </div>
    );
}
