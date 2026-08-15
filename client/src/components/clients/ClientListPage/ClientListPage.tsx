//ClientListPage.tsx
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './ClientListPage.module.css';
import { IoAdd } from 'react-icons/io5';
import { FaPlus } from 'react-icons/fa';
import Header from '../../common/Header/Header';
import Button from '../../common/Button/Button';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import type { Client } from '../../types';
import { fetchClients } from '../../../api/clientApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useAsyncList } from '../../../hooks/useAsyncList';
import { formatPhoneNumber, formatDateUS } from '../formatters';
import { TableListSkeleton } from '../../common/Skeleton';

const ClientListPage: React.FC = () => {
    const {
        data: clients,
        isLoading,
        showLoadError,
        isEmpty,
        loadError,
        retry,
    } = useAsyncList(
        async () => {
            const data = await fetchClients();
            return data.sort((a, b) => (a.fullName > b.fullName ? 1 : -1));
        },
        []
    );
    const [isSearchActive, setIsSearchActive] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedSearchQuery = useDebounce(searchQuery, 300);
    const navigate = useNavigate();

    const filteredClients = useMemo(() => {
        if (!debouncedSearchQuery) return clients;
        const query = debouncedSearchQuery.toLowerCase();
        return clients.filter(c => 
            c.fullName.toLowerCase().includes(query) || 
            c.phoneNumber.includes(query)
        );
    }, [clients, debouncedSearchQuery]);

    const handleAddClientClick = () => {
        navigate('/clients/new');
    };

    const handleClientClick = (clientId: number) => {
        navigate(`/clients/${clientId}`);
    };

    const desktopAddButton = (
        <Button onClick={handleAddClientClick} size="small">
            <IoAdd style={{ marginRight: '4px' }} />Add client
        </Button>
    );

    if (isLoading) {
        return (
            <div className={styles.clientsPage}>
                <Header title="Clients" desktopAction={desktopAddButton} />
                <div className={styles.clientsPage__listContainer}>
                    <TableListSkeleton
                        rows={7}
                        columns={5}
                        columnWidths={['55%', '60%', '40%', '50%', '20%']}
                    />
                </div>
            </div>
        );
    }

    if (showLoadError) {
        return (
            <div className={styles.clientsPage}>
                <Header title="Clients" desktopAction={desktopAddButton} />
                <div className={styles.clientsPage__listContainer}>
                    <DataLoadError error={loadError} onRetry={retry} />
                </div>
            </div>
        );
    }

    return (
        <div className={styles.clientsPage}>
            <Header
                title="Clients"
                onSearchClick={() => setIsSearchActive(prev => !prev)}
                searchActive={isSearchActive}
                onSearchChange={setSearchQuery}
                searchQuery={searchQuery}
                desktopAction={desktopAddButton}
            />
            <div className={styles.clientsPage__listContainer}>
                {isEmpty && !searchQuery ? (
                    <div className={styles.noData}>No clients yet.</div>
                ) : filteredClients.length === 0 && searchQuery ? (
                    <div className={styles.noData}>Nothing found for "{searchQuery}".</div>
                ) : (
                    <>
                        {/* Desktop Table */}
                        <div className={styles.clientsPage__table}>
                            <div className={styles.clientsPage__tableHeader}>
                                <div className={styles.clientsPage__tableCell_name}>Name</div>
                                <div className={styles.clientsPage__tableCell}>Phone</div>
                                <div className={styles.clientsPage__tableCell}>Bookings</div>
                                <div className={styles.clientsPage__tableCell}>Last booking</div>
                                <div className={styles.clientsPage__tableCell_actions}></div>
                            </div>
                            {filteredClients.map(client => (
                                <div 
                                    key={client.id} 
                                    className={styles.clientsPage__tableRow} 
                                    onClick={() => handleClientClick(client.id)}
                                >
                                    <div className={styles.clientsPage__tableCell_name}>
                                        <div className={styles.clientInfo}>
                                            <span>{client.fullName}</span>
                                        </div>
                                    </div>
                                    <div className={`${styles.clientsPage__tableCell} ${styles.clientsPage__phone}`}>
                                        {formatPhoneNumber(client.phoneNumber)}
                                    </div>
                                    <div className={styles.clientsPage__tableCell}>
                                        {client.bookingsCount || 0}
                                    </div>
                                    <div className={styles.clientsPage__tableCell}>
                                        {formatDateUS(client.lastBookingDate)}
                                    </div>
                                    <div className={styles.clientsPage__tableCell_actions}>
                                        <span className={styles.arrowIcon}>&gt;</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                        {/* Mobile List */}
                        <div className={styles.clientsPage__mobileList}>
                            {filteredClients.map(client => (
                                <div 
                                    key={client.id} 
                                    className={styles.clientsPage__mobileItem}
                                    onClick={() => handleClientClick(client.id)}
                                >
                                    <div className={styles.clientsPage__mobileDetails}>
                                        <div className={styles.clientsPage__mobileName}>
                                            {client.fullName}
                                        </div>
                                        <div className={`${styles.clientsPage__mobilePhone} ${styles.clientsPage__phone}`}>
                                            {formatPhoneNumber(client.phoneNumber)}
                                        </div>
                                        <div className={styles.clientsPage__mobileStats}>
                                            <span className={styles.clientsPage__stat}>
                                                Bookings: {client.bookingsCount || 0}
                                            </span>
                                            <span className={styles.clientsPage__stat}>
                                                Last: {formatDateUS(client.lastBookingDate)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className={styles.clientsPage__mobileArrow}>
                                        <span className={styles.arrowIcon}>&gt;</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
            <div className={styles.clientsPage__floatingButton}>
                <Button variant="floating" onClick={handleAddClientClick}>
                    <FaPlus />
                </Button>
            </div>
        </div>
    );
};

export default ClientListPage;