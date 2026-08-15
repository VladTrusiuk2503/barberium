import React from 'react';
import { IoMenu, IoSearch, IoClose } from 'react-icons/io5'; // Додано IoClose
import { useSidebar } from '../../sidebar/Sidebar/SidebarContext';
import styles from './Header.module.css';

interface HeaderProps {
  title: string;
  onSearchClick?: () => void;
  searchActive?: boolean;
  onSearchChange?: (query: string) => void;
  searchQuery?: string;
  desktopAction?: React.ReactNode;
  showSearch?: boolean;
}

const Header: React.FC<HeaderProps> = ({
  title,
  onSearchClick,
  searchActive = false,
  onSearchChange,
  searchQuery = "",
  desktopAction,
}) => {
  const { isSidebarOpen, toggleSidebar } = useSidebar();

  return (
    <header className={styles.header}>
      <div className={styles.header__main}>
        <div className={styles.header__left}>
          {!isSidebarOpen && (
            <button
              className={`${styles.header__iconButton} ${styles.header__menuButton}`}
              onClick={toggleSidebar}
              aria-label="Open menu"
              type="button"
            >
              <IoMenu className={styles.header__icon} />
            </button>
          )}
        </div>
        <h1 className={styles.header__title}>{title}</h1>
        <div className={styles.header__right}>
          <div className={styles.header__desktopAction}>{desktopAction}</div>
          {onSearchClick && (
            <button
              className={`${styles.header__iconButton} ${searchActive ? styles.header__searchActive : ''}`}
              onClick={onSearchClick}
              aria-label={searchActive ? "Close search" : "Search"}
              type="button"
            >
              {searchActive ? (
                <IoClose className={styles.header__icon} />
              ) : (
                <IoSearch className={styles.header__icon} />
              )}
            </button>
          )}
        </div>
      </div>
      {searchActive && onSearchChange && (
        <div className={styles.header__search}>
          <input
            type="text"
            className={styles.header__searchInput}
            placeholder="Search client..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            autoFocus
          />
        </div>
      )}
    </header>
  );
};

export default Header;