import React from 'react';
import styles from './DeleteConfirmationModal.module.css';
import Button from '../Button/Button';
interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}
const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({ isOpen, onClose, onConfirm}) => {
  if (!isOpen) return null;
  return (
    <div className={styles.modal} onClick={onClose}>
      <div className={styles.modal__content} onClick={e => e.stopPropagation()}>
        <h3 className={styles.modal__header}>Confirm Delete</h3>
        <p className={styles.modal__message}>
          Are you sure?
        </p>
        <div className={styles.modal__actions}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm}>Delete</Button>
        </div>
      </div>
    </div>
  );
};
export default DeleteConfirmationModal;