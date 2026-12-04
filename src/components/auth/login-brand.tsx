import Image from "next/image";
import styles from "./login-brand.module.css";

type Props = {
  /** 门户副标题说明 */
  subtitle: string;
  /** 校徽形态：wordmark 适合亮色背景，icon 适合暗色控制台 */
  variant?: "wordmark" | "icon";
  /** 对齐方式 */
  align?: "center" | "left";
};

// 登录页品牌区：校徽 + 系统名「无锡旅游商贸助学宝」+ 副标题
export function LoginBrand({
  subtitle,
  variant = "wordmark",
  align = "center",
}: Props) {
  return (
    <header className={styles.brand} data-align={align}>
      {variant === "icon" ? (
        <Image
          src="/school-icon-logo.png"
          alt="无锡旅游商贸高等职业技术学校"
          width={160}
          height={160}
          priority
          className={styles.iconLogo}
        />
      ) : (
        <Image
          src="/school-logo.png"
          alt="无锡旅游商贸高等职业技术学校"
          width={1500}
          height={234}
          priority
          className={styles.wordmarkLogo}
        />
      )}
      <div className={styles.divider} aria-hidden="true" />
      <div className={styles.textGroup}>
        <h1 className={styles.title}>无锡旅游商贸助学宝</h1>
        <p className={styles.subtitle}>{subtitle}</p>
      </div>
    </header>
  );
}
