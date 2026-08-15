import React from 'react';
import { IoArrowBack, IoSearch } from 'react-icons/io5';
import styles from './BackHeader.module.css';
interface BackHeaderProps {
  title: string;
  onBackClick: () => void;
  onSearchClick?: () => void;
  searchActive?: boolean;
  onSearchChange?: (query: string) => void;
  searchQuery?: string;
  desktopAction?: React.ReactNode;
  showMenu?: boolean;
  showSearch?: boolean;
}
const BackHeader: React.FC<BackHeaderProps> = ({
  title,
  onBackClick,
  onSearchClick,
  searchActive,
  onSearchChange,
  searchQuery,
  desktopAction,
  showMenu = true,
  showSearch = true,
}) => {
  return (
    <header className={styles.header}>
      <div className={styles.header__main}>
        <div className={styles.header__left}>
          {showMenu && (
            <button 
              className={styles.header__iconButton} 
              onClick={onBackClick}
              aria-label="Go back"
              type="button"
            >
              <IoArrowBack className={styles.header__icon} />
            </button>
          )}
        </div>
        <h1 className={styles.header__title}>{title}</h1>
        <div className={styles.header__right}>
          {desktopAction && (
            <div className={styles.header__desktopAction}>{desktopAction}</div>
          )}
          {showSearch && onSearchClick && (
            <button 
              className={styles.header__iconButton} 
              onClick={onSearchClick}
              aria-label="Search"
              type="button"
            >
              <IoSearch className={styles.header__icon} />
            </button>
          )}
        </div>
      </div>
      {searchActive && showSearch && (
        <div className={styles.header__search}>
          <input
            type="text"
            className={styles.header__searchInput}
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
            autoFocus
          />
        </div>
      )}
    </header>
  );
};
export default BackHeader;