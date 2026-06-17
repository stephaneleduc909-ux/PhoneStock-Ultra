/*
 * PhoneStock Ultra - Core business logic.
 *
 * Pure, DOM-independent functions extracted from the inline script in
 * index.html.html so they can be unit tested. The module works both in the
 * browser (attaches to `window.PhoneStockLogic`) and in Node/Jest
 * (`module.exports`). The inline app code consumes these functions, so this
 * file is the single source of truth for the business rules.
 */
/* istanbul ignore next -- environment root detection */
var phoneStockRoot = typeof self !== 'undefined' ? self : this;
(function (root, factory) {
    const api = factory();
    /* istanbul ignore else -- module.exports is always defined under Node/Jest */
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    /* istanbul ignore next -- browser global assignment, not exercised in Node */
    if (root) {
        root.PhoneStockLogic = api;
    }
})(phoneStockRoot, function () {
    'use strict';

    // ==================== IDENTIFIERS & AUTH ====================

    function generateId() {
        return Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    }

    function hashPassword(pwd) {
        return btoa(pwd);
    }

    function verifyPassword(pwd, hash) {
        return btoa(pwd) === hash;
    }

    // ==================== STOCK / ALERTS ====================

    function isLowStock(produit) {
        return !!(produit && produit.seuil && produit.quantite <= produit.seuil);
    }

    function getLowStockProduits(produits) {
        return (produits || []).filter(isLowStock);
    }

    function filterProduits(produits, search) {
        const term = (search || '').toLowerCase();
        return (produits || []).filter(function (p) {
            return p.nom.toLowerCase().includes(term);
        });
    }

    function findProduitByCodeBarre(produits, code) {
        return (produits || []).find(function (p) {
            return p.codeBarre === code;
        });
    }

    /**
     * Insert a new product or update an existing one in place (matching the
     * behaviour of `sauvegarderProduit`). Mutates and returns `produits`.
     */
    function upsertProduit(produits, data, idGen) {
        const gen = idGen || generateId;
        if (data.id) {
            const index = produits.findIndex(function (p) {
                return p.id === data.id;
            });
            if (index !== -1) {
                produits[index] = Object.assign({}, produits[index], {
                    nom: data.nom,
                    codeBarre: data.codeBarre,
                    prix: data.prix,
                    quantite: data.quantite,
                    seuil: data.seuil,
                    fournisseurId: data.fournisseurId,
                    image: data.image
                });
            }
        } else {
            produits.push({
                id: gen(),
                nom: data.nom,
                codeBarre: data.codeBarre,
                prix: data.prix,
                quantite: data.quantite,
                seuil: data.seuil,
                fournisseurId: data.fournisseurId,
                image: data.image
            });
        }
        return produits;
    }

    /** Add `quantite` units to a product's stock. Returns the new quantity. */
    function applyReappro(produit, quantite) {
        produit.quantite += quantite;
        return produit.quantite;
    }

    function isReapproQuantiteValide(quantite) {
        return !(isNaN(quantite) || quantite <= 0);
    }

    // ==================== SALES ====================

    function isSameDay(dateA, dateB) {
        return new Date(dateA).toDateString() === new Date(dateB).toDateString();
    }

    function countVentesForDate(ventes, date) {
        return (ventes || []).filter(function (v) {
            return isSameDay(v.date, date);
        }).length;
    }

    function computeDayRevenue(ventes, date) {
        return (ventes || []).filter(function (v) {
            return isSameDay(v.date, date);
        }).reduce(function (acc, v) {
            return acc + v.prixUnitaire * v.quantite;
        }, 0);
    }

    function filterVentes(ventes, filters) {
        const f = filters || {};
        let filtered = ventes || [];
        if (f.date) {
            const d = new Date(f.date);
            filtered = filtered.filter(function (v) {
                return isSameDay(v.date, d);
            });
        }
        if (f.employeId) {
            filtered = filtered.filter(function (v) {
                return v.employeId === f.employeId;
            });
        }
        return filtered;
    }

    function computeVentesTotal(ventes) {
        return (ventes || []).reduce(function (acc, v) {
            return acc + v.prixUnitaire * v.quantite;
        }, 0);
    }

    function isVenteQuantiteValide(produit, quantite) {
        return !(isNaN(quantite) || quantite <= 0 || quantite > produit.quantite);
    }

    /**
     * Build the sale record for a product, decrement the stock and return the
     * created vente (mirrors the confirm-sale handler).
     */
    function recordVente(produit, currentUser, quantite, options) {
        const opts = options || {};
        const gen = opts.idGen || generateId;
        const dateISO = opts.date || new Date().toISOString();
        const vente = {
            id: gen(),
            produitId: produit.id,
            produitNom: produit.nom,
            employeId: currentUser.id,
            employeNom: currentUser.username,
            quantite: quantite,
            prixUnitaire: produit.prix,
            date: dateISO
        };
        produit.quantite -= quantite;
        return vente;
    }

    // ==================== DEBTS (DETTES) ====================

    function totalPaiementsForDette(detteId, paiements) {
        return (paiements || []).filter(function (p) {
            return p.detteId === detteId;
        }).reduce(function (s, p) {
            return s + p.montant;
        }, 0);
    }

    function statutDette(reste, totalPaye) {
        return reste <= 0 ? 'paye' : (totalPaye > 0 ? 'partiel' : 'impaye');
    }

    function detteInfo(dette, paiements) {
        const totalPaye = totalPaiementsForDette(dette.id, paiements);
        const reste = dette.montantTotal - totalPaye;
        return { totalPaye: totalPaye, reste: reste, statut: statutDette(reste, totalPaye) };
    }

    function isDetteEnRetard(dette, paiements, today) {
        const reste = dette.montantTotal - totalPaiementsForDette(dette.id, paiements);
        return !!(dette.dateEcheance && dette.dateEcheance < today && reste > 0);
    }

    function computeTotalImpayes(dettes, paiements) {
        return (dettes || []).reduce(function (acc, d) {
            const totalPaye = totalPaiementsForDette(d.id, paiements);
            return acc + (d.montantTotal - totalPaye);
        }, 0);
    }

    function filterDettes(dettes, paiements, filters) {
        const f = filters || {};
        return (dettes || []).filter(function (d) {
            if (f.clientId && d.clientId !== f.clientId) return false;
            const totalPaye = totalPaiementsForDette(d.id, paiements);
            const reste = d.montantTotal - totalPaye;
            const statutReel = statutDette(reste, totalPaye);
            if (f.statut && statutReel !== f.statut) return false;
            if (f.date && d.dateEcheance !== f.date) return false;
            return true;
        });
    }

    function computeDettesSummary(dettes, paiements, today) {
        const totalDettes = (dettes || []).reduce(function (acc, d) {
            return acc + d.montantTotal;
        }, 0);
        const totalPaye = (dettes || []).reduce(function (acc, d) {
            return acc + totalPaiementsForDette(d.id, paiements);
        }, 0);
        const totalReste = totalDettes - totalPaye;
        const nbRetard = (dettes || []).filter(function (d) {
            return isDetteEnRetard(d, paiements, today);
        }).length;
        return {
            totalDettes: totalDettes,
            totalPaye: totalPaye,
            totalReste: totalReste,
            nbRetard: nbRetard
        };
    }

    // ==================== VALIDATION ====================

    function validateDette(data) {
        return !(!data.clientId || !data.description || isNaN(data.montantTotal) || data.montantTotal <= 0);
    }

    function validatePaiement(montant, date) {
        if (isNaN(montant) || montant <= 0) return false;
        if (!date) return false;
        return true;
    }

    function codesMatch(nouveau, confirmer) {
        return !!nouveau && nouveau === confirmer;
    }

    // ==================== PDF IMPORT PARSING ====================

    /**
     * Parse a single product line from an imported PDF (mirrors the parsing in
     * the import handler). Returns the parsed product or `{ error }` when the
     * line is malformed or the values are invalid.
     */
    function parseImportLine(line) {
        const parts = String(line).trim().split(/\s+/);
        if (parts.length < 3) {
            return { error: 'too_few' };
        }
        let nom;
        let prix;
        let quantite;
        let seuil = null;
        let codeBarre = null;
        if (parts.length === 3) {
            nom = parts[0];
            prix = parseFloat(parts[1]);
            quantite = parseInt(parts[2]);
        } else if (parts.length === 4) {
            nom = parts[0];
            prix = parseFloat(parts[1]);
            quantite = parseInt(parts[2]);
            seuil = parseInt(parts[3]) || null;
        } else {
            codeBarre = parts[parts.length - 1];
            seuil = parseInt(parts[parts.length - 2]) || null;
            quantite = parseInt(parts[parts.length - 3]);
            prix = parseFloat(parts[parts.length - 4]);
            nom = parts.slice(0, parts.length - 4).join(' ');
        }
        if (isNaN(prix) || isNaN(quantite) || prix <= 0 || quantite < 0) {
            return { error: 'invalid' };
        }
        return { nom: nom, prix: prix, quantite: quantite, seuil: seuil, codeBarre: codeBarre };
    }

    function isDuplicateProduit(produits, candidate) {
        return !!(produits || []).find(function (p) {
            return p.nom === candidate.nom || (candidate.codeBarre && p.codeBarre === candidate.codeBarre);
        });
    }

    /**
     * Import products from raw PDF text. Mutates `produits` by pushing valid,
     * non-duplicate rows and returns `{ success, errors }` counts.
     */
    function importProduitsFromText(text, produits, idGen) {
        const gen = idGen || generateId;
        const lines = String(text).split('\n').map(function (l) {
            return l.trim();
        }).filter(function (l) {
            return l;
        });
        let success = 0;
        let errors = 0;
        lines.forEach(function (line) {
            const parsed = parseImportLine(line);
            if (parsed.error) {
                errors++;
                return;
            }
            if (isDuplicateProduit(produits, parsed)) {
                errors++;
                return;
            }
            produits.push({
                id: gen(),
                nom: parsed.nom,
                codeBarre: parsed.codeBarre,
                prix: parsed.prix,
                quantite: parsed.quantite,
                seuil: parsed.seuil,
                fournisseurId: null,
                image: null
            });
            success++;
        });
        return { success: success, errors: errors };
    }

    return {
        generateId: generateId,
        hashPassword: hashPassword,
        verifyPassword: verifyPassword,
        isLowStock: isLowStock,
        getLowStockProduits: getLowStockProduits,
        filterProduits: filterProduits,
        findProduitByCodeBarre: findProduitByCodeBarre,
        upsertProduit: upsertProduit,
        applyReappro: applyReappro,
        isReapproQuantiteValide: isReapproQuantiteValide,
        isSameDay: isSameDay,
        countVentesForDate: countVentesForDate,
        computeDayRevenue: computeDayRevenue,
        filterVentes: filterVentes,
        computeVentesTotal: computeVentesTotal,
        isVenteQuantiteValide: isVenteQuantiteValide,
        recordVente: recordVente,
        totalPaiementsForDette: totalPaiementsForDette,
        statutDette: statutDette,
        detteInfo: detteInfo,
        isDetteEnRetard: isDetteEnRetard,
        computeTotalImpayes: computeTotalImpayes,
        filterDettes: filterDettes,
        computeDettesSummary: computeDettesSummary,
        validateDette: validateDette,
        validatePaiement: validatePaiement,
        codesMatch: codesMatch,
        parseImportLine: parseImportLine,
        isDuplicateProduit: isDuplicateProduit,
        importProduitsFromText: importProduitsFromText
    };
});
