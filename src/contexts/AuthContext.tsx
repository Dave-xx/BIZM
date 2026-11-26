import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
  serverTimestamp,
  getDoc,
  arrayUnion,
} from 'firebase/firestore';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AppNotification,
  AuditLog,
  Business,
  BusinessMember,
  Customer,
  Expense,
  InventoryMovement,
  PaymentRecord,
  Product,
  ROLE_PERMISSIONS,
  Sale,
  Supplier,
  SupplierPayment,
  TeamInvite,
  UserMembership,
  UserProfile,
  UserRole,
} from '../types/bizpilot';

interface AuthContextValue {
  firebaseUser: User | null;
  authLoading: boolean;
  workspaceLoading: boolean;
  userProfile: UserProfile | null;
  memberships: UserMembership[];
  pendingInvites: TeamInvite[];
  activeBusiness: Business | null;
  currentRole: UserRole;
  permissions: (typeof ROLE_PERMISSIONS)[UserRole];
  products: Product[];
  sales: Sale[];
  payments: PaymentRecord[];
  expenses: Expense[];
  customers: Customer[];
  suppliers: Supplier[];
  supplierPayments: SupplierPayment[];
  inventoryMovements: InventoryMovement[];
  notifications: AppNotification[];
  members: BusinessMember[];
  auditLogs: AuditLog[];
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  switchBusiness: (businessId: string) => Promise<void>;
  acceptInvite: (invite: TeamInvite) => Promise<void>;
  getAuthToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [pendingInvites, setPendingInvites] = useState<TeamInvite[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      if (!user) {
        setUserProfile(null);
        setMemberships([]);
        setPendingInvites([]);
        setActiveBusinessId(null);
        setActiveBusiness(null);
      }
    });
    return unsub;
  }, []);

  // Subscribe to user profile, memberships, and pending invites
  useEffect(() => {
    if (!firebaseUser) return;
    setWorkspaceLoading(true);
    const uid = firebaseUser.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const prof = snap.data() as UserProfile;
          setUserProfile(prof);
          if (prof.activeBusinessId) {
            setActiveBusinessId(prof.activeBusinessId);
          }
        } else {
          setUserProfile(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubMemberships = onSnapshot(
      collection(db, 'userBusinesses', uid, 'memberships'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserMembership).filter((m) => m.status === 'active');
        setMemberships(list);
        if (list.length > 0) {
          setActiveBusinessId((prev) => (prev && list.some((m) => m.businessId === prev) ? prev : list[0].businessId));
        } else {
          setActiveBusinessId(null);
          setActiveBusiness(null);
        }
        setWorkspaceLoading(false);
      },
      (err) => {
        setWorkspaceLoading(false);
        handleFirestoreError(err, OperationType.LIST, `userBusinesses/${uid}/memberships`);
      }
    );

    let unsubInvites = () => {};
    if (firebaseUser.email) {
      const qInv = query(
        collection(db, 'invites'),
        where('email', '==', firebaseUser.email.toLowerCase())
      );
      unsubInvites = onSnapshot(
        qInv,
        (snap) => {
          setPendingInvites(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as TeamInvite))
              .filter((i) => i.status === 'pending')
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
      );
    }

    return () => {
      unsubProfile();
      unsubMemberships();
      unsubInvites();
    };
  }, [firebaseUser]);

  // Subscribe to active business & all its operational collections
  useEffect(() => {
    if (!firebaseUser || !activeBusinessId) {
      setProducts([]);
      setSales([]);
      setPayments([]);
      setExpenses([]);
      setCustomers([]);
      setSuppliers([]);
      setSupplierPayments([]);
      setInventoryMovements([]);
      setNotifications([]);
      setMembers([]);
      setAuditLogs([]);
      return;
    }

    const uid = firebaseUser.uid;
    const bizId = activeBusinessId;

    const unsubBiz = onSnapshot(
      doc(db, 'businesses', bizId),
      (snap) => {
        if (snap.exists()) {
          setActiveBusiness({ id: snap.id, ...snap.data() } as Business);
        } else {
          setActiveBusiness(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `businesses/${bizId}`)
    );

    const scopedQuery = (colName: string, orderField?: string) => {
      const base = query(
        collection(db, 'businesses', bizId, colName),
        where('businessId', '==', bizId),
        where('memberUids', 'array-contains', uid)
      );
      return orderField ? query(base, orderBy(orderField, 'desc')) : base;
    };

    const unsubs = [
      unsubBiz,
      onSnapshot(
        scopedQuery('products'),
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Product))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/products`)
      ),
      onSnapshot(
        scopedQuery('sales'),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Sale));
          list.sort((a, b) => b.saleDate.localeCompare(a.saleDate));
          setSales(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/sales`)
      ),
      onSnapshot(
        scopedQuery('payments'),
        (snap) => setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PaymentRecord))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/payments`)
      ),
      onSnapshot(
        scopedQuery('expenses'),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Expense));
          list.sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
          setExpenses(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/expenses`)
      ),
      onSnapshot(
        scopedQuery('customers'),
        (snap) => setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Customer))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/customers`)
      ),
      onSnapshot(
        scopedQuery('suppliers'),
        (snap) => setSuppliers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Supplier))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/suppliers`)
      ),
      onSnapshot(
        scopedQuery('supplierPayments'),
        (snap) => setSupplierPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SupplierPayment))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/supplierPayments`)
      ),
      onSnapshot(
        scopedQuery('inventoryMovements'),
        (snap) => setInventoryMovements(snap.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryMovement))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/inventoryMovements`)
      ),
      onSnapshot(
        scopedQuery('notifications'),
        (snap) => setNotifications(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/notifications`)
      ),
      onSnapshot(
        scopedQuery('members'),
        (snap) => setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as BusinessMember))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/members`)
      ),
      onSnapshot(
        scopedQuery('auditLogs'),
        (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditLog))),
        (err) => handleFirestoreError(err, OperationType.LIST, `businesses/${bizId}/auditLogs`)
      ),
    ];

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [firebaseUser, activeBusinessId]);

  const currentRole: UserRole = useMemo(() => {
    if (!activeBusinessId) return 'owner';
    const mem = memberships.find((m) => m.businessId === activeBusinessId);
    return mem?.role || 'owner';
  }, [memberships, activeBusinessId]);

  const permissions = useMemo(() => ROLE_PERMISSIONS[currentRole], [currentRole]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleAuthProvider);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const switchBusiness = async (businessId: string) => {
    setActiveBusinessId(businessId);
    if (firebaseUser) {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'users', firebaseUser.uid),
        { activeBusinessId: businessId, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await batch.commit();
    }
  };

  const acceptInvite = async (invite: TeamInvite) => {
    if (!firebaseUser) return;
    const bizSnap = await getDoc(doc(db, 'businesses', invite.businessId));
    const currentMemberUids = bizSnap.exists() ? (bizSnap.data().memberUids as string[]) : [];
    const updatedUids = Array.from(new Set([...currentMemberUids, firebaseUser.uid]));

    const batch = writeBatch(db);
    batch.update(doc(db, 'invites', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', invite.businessId, 'members', firebaseUser.uid), {
      businessId: invite.businessId,
      memberUids: updatedUids,
      uid: firebaseUser.uid,
      email: firebaseUser.email || invite.email,
      fullName: firebaseUser.displayName || invite.fullName,
      role: invite.role,
      status: 'active',
      invitedBy: invite.invitedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userBusinesses', firebaseUser.uid, 'memberships', invite.businessId), {
      businessId: invite.businessId,
      businessName: invite.businessName,
      role: invite.role,
      status: 'active',
      joinedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'businesses', invite.businessId), {
      memberUids: arrayUnion(firebaseUser.uid),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    setActiveBusinessId(invite.businessId);
  };

  const getAuthToken = async () => {
    if (!firebaseUser) throw new Error('Not authenticated');
    return firebaseUser.getIdToken();
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authLoading,
        workspaceLoading,
        userProfile,
        memberships,
        pendingInvites,
        activeBusiness,
        currentRole,
        permissions,
        products,
        sales,
        payments,
        expenses,
        customers,
        suppliers,
        supplierPayments,
        inventoryMovements,
        notifications,
        members,
        auditLogs,
        signInWithGoogle,
        signOut,
        switchBusiness,
        acceptInvite,
        getAuthToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
