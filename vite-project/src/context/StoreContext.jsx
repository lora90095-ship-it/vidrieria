import React, { createContext, useState, useEffect, useContext } from 'react';
import { formatCurrency } from '../utils/helpers';
import useLocalStorage from '../hooks/useLocalStorage';

export const StoreContext = createContext();

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within StoreProvider');
  }
  return context;
}

export function StoreProvider({ children }) {
  const [sales, setSales] = useLocalStorage('vid_sales', []);
  const [fiados, setFiados] = useLocalStorage('vid_fiados', []);
  const [products, setProducts] = useLocalStorage('vid_products', []);
  const [bankAccounts, setBankAccounts] = useLocalStorage('vid_bankAccounts', []);
  const [payments, setPayments] = useLocalStorage('vid_payments', []);
  const [expenses, setExpenses] = useLocalStorage('vid_expenses', []);
  const [company, setCompany] = useLocalStorage('vid_company', {
    name: '',
    address: '',
    phone: '',
    email: '',
    logo: '' // can be a URL or dataURL
  });

  const actions = {
    // PRODUCTOS
    addProduct: (product) => {
      const newProduct = {
        ...product,
        id: product.id || Date.now().toString(),
      };
      setProducts(prev => [...prev, newProduct]);
    },

    updateProduct: (id, updates) => {
      setProducts(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
    },

    deleteProduct: (id) => {
      setProducts(prev => prev.filter(p => p.id !== id));
    },

    // VENTAS
    addSale: (sale) => {
      const newSale = {
        ...sale,
        id: sale.id || Date.now().toString(),
        date: sale.date || new Date().toISOString(),
        payments: sale.payments || [],
        pagado: 0,
      };
      // Descontar stock por cada item vendido (solo productos, no servicios)
      if (newSale.items && Array.isArray(newSale.items)) {
        setProducts(prev => {
          const next = [...prev];
          newSale.items.forEach(it => {
            const idx = next.findIndex(p => String(p.id) === String(it.id));
            if (idx !== -1 && !String(it.id).startsWith('svc_')) {
              // Es un producto: descontar stock
              const qty = Number(it.qty || it.quantity || 0);
              next[idx] = { ...next[idx], stock: Math.max(0, Number(next[idx].stock || 0) - qty) };
            }
          });
          return next;
        });
      }
      setSales(prev => [...prev, newSale]);
      return newSale;
    },

    registerSale: async (sale) => {
      // alias for addSale but returns the registered sale
      const newSale = {
        ...sale,
        id: sale.id || Date.now().toString(),
        date: sale.date || new Date().toISOString(),
        payments: sale.payments || [],
      };
      // Descontar stock por cada item vendido (solo productos, no servicios)
      if (newSale.items && Array.isArray(newSale.items)) {
        setProducts(prev => {
          const next = [...prev];
          newSale.items.forEach(it => {
            const idx = next.findIndex(p => String(p.id) === String(it.id));
            if (idx !== -1 && !String(it.id).startsWith('svc_')) {
              // Es un producto: descontar stock
              const qty = Number(it.qty || it.quantity || 0);
              next[idx] = { ...next[idx], stock: Math.max(0, Number(next[idx].stock || 0) - qty) };
            }
          });
          return next;
        });
      }
      setSales(prev => [...prev, newSale]);
      return newSale;
    },

    registerSaleStateChange: async (saleId, updates) => {
      setSales(prev => prev.map(s => s.id === saleId ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s));
      return { ok: true };
    },

    deleteSale: (saleId) => {
      // Revert stock for products in the sale (if products stored by numeric id)
      const sale = (sales || []).find(s => s.id === saleId);
      if (sale && sale.items && sale.items.length) {
        setProducts(prev => {
          const next = [...prev];
          sale.items.forEach(it => {
            try {
              const rawId = typeof it.id === 'string' && it.id.startsWith('svc_') ? parseInt(it.id.replace('svc_', '')) : it.id;
              const idx = next.findIndex(p => String(p.id) === String(rawId));
              if (idx !== -1 && next[idx].stock != null) {
                next[idx] = { ...next[idx], stock: Number(next[idx].stock || 0) + Number(it.qty || 0) };
              }
            } catch (e) { }
          });
          return next;
        });
      }
      setSales(prev => prev.filter(s => s.id !== saleId));
      return { ok: true };
    },

    updateSale: (id, updates) => {
      setSales(prev => prev.map(s => {
        if (s.id === id) {
          // Si los items cambiaron, sincronizar stock
          if (updates.items && Array.isArray(updates.items)) {
            const originalItems = s.items || [];
            setProducts(prevProd => {
              const next = [...prevProd];
              
              // Primero: revertir stock de los items originales
              originalItems.forEach(oldIt => {
                const idx = next.findIndex(p => String(p.id) === String(oldIt.id));
                if (idx !== -1 && !String(oldIt.id).startsWith('svc_')) {
                  const qty = Number(oldIt.qty || oldIt.quantity || 0);
                  next[idx] = { ...next[idx], stock: Number(next[idx].stock || 0) + qty };
                }
              });
              
              // Luego: descontar stock de los nuevos items
              updates.items.forEach(newIt => {
                const idx = next.findIndex(p => String(p.id) === String(newIt.id));
                if (idx !== -1 && !String(newIt.id).startsWith('svc_')) {
                  const qty = Number(newIt.qty || newIt.quantity || 0);
                  next[idx] = { ...next[idx], stock: Math.max(0, Number(next[idx].stock || 0) - qty) };
                }
              });
              
              return next;
            });
          }
          return { ...s, ...updates };
        }
        return s;
      }));
    },

    // PAGOS DE VENTAS
    registerPayment: (payment) => {
      const { relatedId, type, amount, metodo, accountId, date } = payment;
      
      if (type === 'sale') {
        setSales(prev => prev.map(s => {
          if (s.id === relatedId) {
            const newPayment = {
              id: Date.now().toString(),
              amount: Number(amount),
              metodo: metodo || 'efectivo',
              accountId: accountId || null,
              date: date || new Date().toISOString(),
            };
            const payments = [...(s.payments || []), newPayment];
            const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
            return {
              ...s,
              payments,
              pagado: totalPaid,
              pagado_completo: totalPaid >= (s.total || 0),
            };
          }
          return s;
        }));

        // Sincronizar con fiado si es venta de fiado
        setSales(prevSales => {
          const sale = prevSales.find(s => s.id === relatedId);
          if (sale && sale.type === 'fiado' && sale.clienteFiado) {
            setFiados(prevFiados => prevFiados.map(f => {
              if (f.id === sale.clienteFiado) {
                const movimiento = f.movimientos?.find(m => m.saleId === relatedId);
                if (movimiento) {
                  return {
                    ...f,
                    movimientos: f.movimientos.map(m => {
                      if (m.id === movimiento.id) {
                        const payments = [...(m.payments || []), {
                          id: Date.now().toString(),
                          amount: Number(amount),
                          method: metodo || 'efectivo',
                          date: date || new Date().toISOString(),
                        }];
                        const pagado = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
                        return { ...m, payments, pagado };
                      }
                      return m;
                    }),
                  };
                }
              }
              return f;
            }));
          }
          return prevSales;
        });
      }
    },

    // CLIENTES FIADOS
    addFiadoClient: (client) => {
      const newClient = {
        ...client,
        id: client.id || Date.now(),
        nombre: client.nombre || '',
        dni: client.dni || '',
        telefono: client.telefono || '',
        direccion: client.direccion || '',
        limite: Number(client.limite || 0),
        deuda: Number(client.deuda || 0),
        movimientos: client.movimientos || [],
      };
      setFiados(prev => [...prev, newClient]);
      return newClient;
    },

    updateFiadoClient: (clientId, updates) => {
      setFiados(prev => prev.map(c => c.id === clientId ? { ...c, ...updates } : c));
    },

    deleteFiadoClient: (clientId) => {
      setFiados(prev => prev.filter(c => c.id !== clientId));
    },

    removeFiadoClient: (clientId) => {
      setFiados(prev => prev.filter(c => c.id !== clientId));
    },

    // MOVIMIENTOS DE FIADO (ENTRADAS DE DEUDA)
    addFiadoEntry: (clientId, entry) => {
      setFiados(prev => prev.map(c => {
        if (c.id === clientId) {
          const newEntry = {
            ...entry,
            id: entry.id || Date.now(),
            dateTaken: entry.dateTaken || new Date().toISOString().slice(0, 10),
            dueDate: entry.dueDate || null,
            amount: Number(entry.amount || 0),
            payments: entry.payments || [],
            active: entry.active !== false,
            saleId: entry.saleId || null,
          };
          const newDeuda = Number(c.deuda || 0) + Number(entry.amount || 0);
          return {
            ...c,
            movimientos: [...(c.movimientos || []), newEntry],
            deuda: newDeuda,
          };
        }
        return c;
      }));
    },

    updateFiadoEntry: (clientId, entryId, updates) => {
      setFiados(prev => prev.map(c => {
        if (c.id === clientId) {
          const newMovimientos = c.movimientos.map(m => {
            if (m.id === entryId) {
              return { ...m, ...updates };
            }
            return m;
          });
          return { ...c, movimientos: newMovimientos };
        }
        return c;
      }));
    },

    removeFiadoEntry: (clientId, entryId) => {
      setFiados(prev => prev.map(c => {
        if (c.id === clientId) {
          const entry = c.movimientos.find(m => m.id === entryId);
          const newDeuda = entry ? Number(c.deuda || 0) - Number(entry.amount || 0) : Number(c.deuda || 0);
          return {
            ...c,
            movimientos: c.movimientos.filter(m => m.id !== entryId),
            deuda: Math.max(0, newDeuda),
          };
        }
        return c;
      }));
    },

    toggleFiadoEntryActive: (clientId, entryId) => {
      setFiados(prev => prev.map(c => {
        if (c.id === clientId) {
          return {
            ...c,
            movimientos: c.movimientos.map(m => {
              if (m.id === entryId) {
                return { ...m, active: !m.active };
              }
              return m;
            }),
          };
        }
        return c;
      }));
    },

    // PAGOS DE FIADO
    registerFiadoPayment: (clientId, entryId, paymentData) => {
      let success = false;
      setFiados(prev => prev.map(c => {
        if (c.id === clientId) {
          const newMovimientos = c.movimientos.map(m => {
            if (m.id === entryId) {
              const newPayment = {
                id: Date.now().toString(),
                amount: Number(paymentData.amount || 0),
                method: paymentData.method || 'efectivo',
                accountId: paymentData.accountId || null,
                date: paymentData.date || new Date().toISOString(),
              };
              const payments = [...(m.payments || []), newPayment];
              const pagado = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
              success = true;
              return { ...m, payments, pagado };
            }
            return m;
          });
          // Recalcular deuda total
          const totalDeuda = newMovimientos.reduce((sum, m) => {
            if (m.active !== false) {
              const pagado = (m.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
              return sum + Math.max(0, Number(m.amount || 0) - pagado);
            }
            return sum;
          }, 0);
          return { ...c, movimientos: newMovimientos, deuda: totalDeuda };
        }
        return c;
      }));
      return { ok: success };
    },

    // COMPANY SETTINGS
    updateCompany: (patch) => {
      setCompany(prev => ({ ...(prev || {}), ...(patch || {}) }));
      return { ok: true };
    },

    // CUENTAS BANCARIAS
    addBankAccount: (account) => {
      const newAccount = {
        ...account,
        id: account.id || Date.now().toString(),
        bankName: account.bankName || '',
        number: account.number || '',
        type: account.type || '',
        holder: account.holder || '',
      };
      setBankAccounts(prev => [...prev, newAccount]);
    },

    updateBankAccount: (id, updates) => {
      setBankAccounts(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));
    },

    deleteBankAccount: (id) => {
      setBankAccounts(prev => prev.filter(b => b.id !== id));
    },

    // GASTOS / EXPENSES
    addExpense: (expense) => {
      const newExpense = {
        ...expense,
        id: expense.id || ('exp_' + Date.now().toString()),
        date: expense.date || new Date().toISOString(),
      };
      setExpenses(prev => [...prev, newExpense]);
      return newExpense;
    },

    updateExpense: (id, updates) => {
      setExpenses(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
    },

    deleteExpense: (id) => {
      setExpenses(prev => prev.filter(e => e.id !== id));
    },
  };

  return (
    <StoreContext.Provider value={{
      sales,
      fiados,
      products,
      bankAccounts,
      payments,
      expenses,
      company,
      actions,
    }}>
      {children}
    </StoreContext.Provider>
  );
}