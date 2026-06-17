const logic = require('../src/logic');

describe('identifiers & auth', () => {
    describe('generateId', () => {
        test('returns a string combining a timestamp and a random suffix', () => {
            const id = logic.generateId();
            expect(typeof id).toBe('string');
            expect(id).toMatch(/^\d+-[a-z0-9]+$/);
        });

        test('produces unique values across successive calls', () => {
            const ids = new Set();
            for (let i = 0; i < 1000; i++) {
                ids.add(logic.generateId());
            }
            expect(ids.size).toBe(1000);
        });
    });

    describe('hashPassword / verifyPassword', () => {
        test('hashPassword base64-encodes the password', () => {
            expect(logic.hashPassword('123')).toBe(Buffer.from('123').toString('base64'));
            expect(logic.hashPassword('secret')).toBe('c2VjcmV0');
        });

        test('verifyPassword returns true for a matching password/hash', () => {
            const hash = logic.hashPassword('motdepasse');
            expect(logic.verifyPassword('motdepasse', hash)).toBe(true);
        });

        test('verifyPassword returns false for a wrong password', () => {
            const hash = logic.hashPassword('motdepasse');
            expect(logic.verifyPassword('mauvais', hash)).toBe(false);
        });

        test('verifyPassword is case sensitive', () => {
            const hash = logic.hashPassword('Abc');
            expect(logic.verifyPassword('abc', hash)).toBe(false);
        });
    });
});

describe('stock & products', () => {
    describe('isLowStock', () => {
        test('true when quantity is at or below the threshold', () => {
            expect(logic.isLowStock({ quantite: 2, seuil: 3 })).toBe(true);
            expect(logic.isLowStock({ quantite: 3, seuil: 3 })).toBe(true);
        });

        test('false when quantity is above the threshold', () => {
            expect(logic.isLowStock({ quantite: 5, seuil: 3 })).toBe(false);
        });

        test('false when there is no threshold defined', () => {
            expect(logic.isLowStock({ quantite: 0, seuil: null })).toBe(false);
            expect(logic.isLowStock({ quantite: 0, seuil: 0 })).toBe(false);
            expect(logic.isLowStock({ quantite: 0 })).toBe(false);
        });

        test('false for a missing product', () => {
            expect(logic.isLowStock(null)).toBe(false);
            expect(logic.isLowStock(undefined)).toBe(false);
        });
    });

    describe('getLowStockProduits', () => {
        const produits = [
            { id: 'a', nom: 'A', quantite: 1, seuil: 3 },
            { id: 'b', nom: 'B', quantite: 10, seuil: 2 },
            { id: 'c', nom: 'C', quantite: 0, seuil: null }
        ];

        test('returns only products at/under threshold', () => {
            const result = logic.getLowStockProduits(produits);
            expect(result.map((p) => p.id)).toEqual(['a']);
        });

        test('returns an empty array for empty/undefined input', () => {
            expect(logic.getLowStockProduits([])).toEqual([]);
            expect(logic.getLowStockProduits(undefined)).toEqual([]);
        });
    });

    describe('filterProduits', () => {
        const produits = [
            { id: '1', nom: 'Batterie iPhone 11' },
            { id: '2', nom: 'Écran Samsung S21' },
            { id: '3', nom: 'Chargeur USB-C' }
        ];

        test('filters case-insensitively by name substring', () => {
            expect(logic.filterProduits(produits, 'iphone').map((p) => p.id)).toEqual(['1']);
            expect(logic.filterProduits(produits, 'S').map((p) => p.id)).toEqual(['2', '3']);
        });

        test('returns all products for an empty search', () => {
            expect(logic.filterProduits(produits, '')).toHaveLength(3);
            expect(logic.filterProduits(produits, undefined)).toHaveLength(3);
        });

        test('returns an empty array when nothing matches', () => {
            expect(logic.filterProduits(produits, 'zzz')).toEqual([]);
        });

        test('handles undefined product list', () => {
            expect(logic.filterProduits(undefined, 'a')).toEqual([]);
        });
    });

    describe('findProduitByCodeBarre', () => {
        const produits = [
            { id: '1', codeBarre: '123' },
            { id: '2', codeBarre: '456' }
        ];

        test('finds the product matching the barcode', () => {
            expect(logic.findProduitByCodeBarre(produits, '456').id).toBe('2');
        });

        test('returns undefined when no barcode matches', () => {
            expect(logic.findProduitByCodeBarre(produits, '999')).toBeUndefined();
            expect(logic.findProduitByCodeBarre(undefined, '999')).toBeUndefined();
        });
    });

    describe('upsertProduit', () => {
        test('adds a new product with a generated id when no id is given', () => {
            const produits = [];
            logic.upsertProduit(
                produits,
                { nom: 'Coque', codeBarre: '1', prix: 5000, quantite: 10, seuil: 2, fournisseurId: null, image: null },
                () => 'fixed-id'
            );
            expect(produits).toHaveLength(1);
            expect(produits[0]).toMatchObject({ id: 'fixed-id', nom: 'Coque', prix: 5000, quantite: 10 });
        });

        test('updates an existing product in place, preserving other fields', () => {
            const produits = [{ id: 'x', nom: 'Old', prix: 1, quantite: 1, seuil: 1, fournisseurId: 'f1', image: 'img', extra: 'keep' }];
            logic.upsertProduit(produits, {
                id: 'x',
                nom: 'New',
                codeBarre: '9',
                prix: 2,
                quantite: 5,
                seuil: 3,
                fournisseurId: 'f2',
                image: null
            });
            expect(produits).toHaveLength(1);
            expect(produits[0]).toMatchObject({ id: 'x', nom: 'New', prix: 2, quantite: 5, extra: 'keep' });
        });

        test('is a no-op when updating a non-existent id', () => {
            const produits = [{ id: 'x', nom: 'Old' }];
            logic.upsertProduit(produits, { id: 'missing', nom: 'New' });
            expect(produits).toHaveLength(1);
            expect(produits[0].nom).toBe('Old');
        });

        test('uses the default id generator when none is provided', () => {
            const produits = [];
            logic.upsertProduit(produits, { nom: 'Auto', prix: 1, quantite: 1 });
            expect(produits[0].id).toMatch(/^\d+-[a-z0-9]+$/);
        });
    });

    describe('applyReappro / isReapproQuantiteValide', () => {
        test('applyReappro increments the stock and returns the new value', () => {
            const produit = { quantite: 4 };
            expect(logic.applyReappro(produit, 6)).toBe(10);
            expect(produit.quantite).toBe(10);
        });

        test('isReapproQuantiteValide rejects non-positive or NaN values', () => {
            expect(logic.isReapproQuantiteValide(5)).toBe(true);
            expect(logic.isReapproQuantiteValide(0)).toBe(false);
            expect(logic.isReapproQuantiteValide(-3)).toBe(false);
            expect(logic.isReapproQuantiteValide(NaN)).toBe(false);
        });
    });
});

describe('sales (ventes)', () => {
    const refDate = new Date('2025-06-17T10:00:00.000Z');

    describe('isSameDay', () => {
        test('true for two timestamps on the same calendar day', () => {
            expect(logic.isSameDay('2025-06-17T01:00:00Z', '2025-06-17T23:00:00Z')).toBe(true);
        });
        test('false for different days', () => {
            expect(logic.isSameDay('2025-06-17T01:00:00Z', '2025-06-18T01:00:00Z')).toBe(false);
        });
    });

    const ventes = [
        { id: 'v1', employeId: 'e1', prixUnitaire: 100, quantite: 2, date: '2025-06-17T08:00:00.000Z' },
        { id: 'v2', employeId: 'e2', prixUnitaire: 50, quantite: 1, date: '2025-06-17T20:00:00.000Z' },
        { id: 'v3', employeId: 'e1', prixUnitaire: 200, quantite: 3, date: '2025-06-16T08:00:00.000Z' }
    ];

    describe('countVentesForDate', () => {
        test('counts sales on the given day', () => {
            expect(logic.countVentesForDate(ventes, refDate)).toBe(2);
        });
        test('returns 0 when no sales match', () => {
            expect(logic.countVentesForDate(ventes, new Date('2020-01-01'))).toBe(0);
            expect(logic.countVentesForDate(undefined, refDate)).toBe(0);
        });
    });

    describe('computeDayRevenue', () => {
        test('sums prixUnitaire * quantite for the given day', () => {
            // v1: 100*2=200, v2: 50*1=50 => 250
            expect(logic.computeDayRevenue(ventes, refDate)).toBe(250);
        });
        test('returns 0 for a day with no sales', () => {
            expect(logic.computeDayRevenue(ventes, new Date('2020-01-01'))).toBe(0);
        });
        test('returns 0 for undefined sales', () => {
            expect(logic.computeDayRevenue(undefined, refDate)).toBe(0);
        });
    });

    describe('filterVentes', () => {
        test('returns all sales when no filters are provided', () => {
            expect(logic.filterVentes(ventes, {})).toHaveLength(3);
            expect(logic.filterVentes(ventes)).toHaveLength(3);
        });
        test('filters by date', () => {
            expect(logic.filterVentes(ventes, { date: '2025-06-16' }).map((v) => v.id)).toEqual(['v3']);
        });
        test('filters by employee', () => {
            expect(logic.filterVentes(ventes, { employeId: 'e1' }).map((v) => v.id)).toEqual(['v1', 'v3']);
        });
        test('filters by date and employee combined', () => {
            expect(logic.filterVentes(ventes, { date: '2025-06-17', employeId: 'e1' }).map((v) => v.id)).toEqual(['v1']);
        });
        test('returns an empty array for undefined sales', () => {
            expect(logic.filterVentes(undefined, {})).toEqual([]);
        });
    });

    describe('computeVentesTotal', () => {
        test('sums revenue across all sales', () => {
            // 200 + 50 + 600 = 850
            expect(logic.computeVentesTotal(ventes)).toBe(850);
        });
        test('returns 0 for empty input', () => {
            expect(logic.computeVentesTotal([])).toBe(0);
            expect(logic.computeVentesTotal(undefined)).toBe(0);
        });
    });

    describe('isVenteQuantiteValide', () => {
        const produit = { quantite: 5 };
        test('true for a valid quantity within stock', () => {
            expect(logic.isVenteQuantiteValide(produit, 1)).toBe(true);
            expect(logic.isVenteQuantiteValide(produit, 5)).toBe(true);
        });
        test('false for zero, negative, NaN or above stock', () => {
            expect(logic.isVenteQuantiteValide(produit, 0)).toBe(false);
            expect(logic.isVenteQuantiteValide(produit, -1)).toBe(false);
            expect(logic.isVenteQuantiteValide(produit, NaN)).toBe(false);
            expect(logic.isVenteQuantiteValide(produit, 6)).toBe(false);
        });
    });

    describe('recordVente', () => {
        test('builds a vente record and decrements the stock', () => {
            const produit = { id: 'p1', nom: 'Batterie', prix: 16250, quantite: 10 };
            const user = { id: 'e1', username: 'jean' };
            const vente = logic.recordVente(produit, user, 3, { idGen: () => 'vid', date: '2025-06-17T10:00:00.000Z' });
            expect(vente).toEqual({
                id: 'vid',
                produitId: 'p1',
                produitNom: 'Batterie',
                employeId: 'e1',
                employeNom: 'jean',
                quantite: 3,
                prixUnitaire: 16250,
                date: '2025-06-17T10:00:00.000Z'
            });
            expect(produit.quantite).toBe(7);
        });

        test('falls back to generated id and current date when no options given', () => {
            const produit = { id: 'p1', nom: 'X', prix: 1, quantite: 2 };
            const user = { id: 'e1', username: 'jean' };
            const before = Date.now();
            const vente = logic.recordVente(produit, user, 1);
            expect(vente.id).toMatch(/^\d+-[a-z0-9]+$/);
            expect(new Date(vente.date).getTime()).toBeGreaterThanOrEqual(before);
            expect(produit.quantite).toBe(1);
        });
    });
});

describe('debts (dettes)', () => {
    const dettes = [
        { id: 'd1', clientId: 'c1', montantTotal: 1000, dateEcheance: '2025-01-01' },
        { id: 'd2', clientId: 'c2', montantTotal: 500, dateEcheance: '2999-01-01' },
        { id: 'd3', clientId: 'c1', montantTotal: 300, dateEcheance: '2999-01-01' }
    ];
    const paiements = [
        { id: 'p1', detteId: 'd1', montant: 400 },
        { id: 'p2', detteId: 'd1', montant: 200 },
        { id: 'p3', detteId: 'd3', montant: 300 }
    ];

    describe('totalPaiementsForDette', () => {
        test('sums payments belonging to a debt', () => {
            expect(logic.totalPaiementsForDette('d1', paiements)).toBe(600);
            expect(logic.totalPaiementsForDette('d3', paiements)).toBe(300);
        });
        test('returns 0 when there are no payments', () => {
            expect(logic.totalPaiementsForDette('d2', paiements)).toBe(0);
            expect(logic.totalPaiementsForDette('d1', undefined)).toBe(0);
        });
    });

    describe('statutDette', () => {
        test('paye when nothing remains', () => {
            expect(logic.statutDette(0, 1000)).toBe('paye');
            expect(logic.statutDette(-50, 1000)).toBe('paye');
        });
        test('partiel when partly paid', () => {
            expect(logic.statutDette(400, 600)).toBe('partiel');
        });
        test('impaye when nothing was paid', () => {
            expect(logic.statutDette(1000, 0)).toBe('impaye');
        });
    });

    describe('detteInfo', () => {
        test('computes totalPaye, reste and statut (partiel)', () => {
            expect(logic.detteInfo(dettes[0], paiements)).toEqual({ totalPaye: 600, reste: 400, statut: 'partiel' });
        });
        test('computes a fully paid debt', () => {
            expect(logic.detteInfo(dettes[2], paiements)).toEqual({ totalPaye: 300, reste: 0, statut: 'paye' });
        });
        test('computes an unpaid debt', () => {
            expect(logic.detteInfo(dettes[1], paiements)).toEqual({ totalPaye: 0, reste: 500, statut: 'impaye' });
        });
    });

    describe('isDetteEnRetard', () => {
        const today = '2025-06-17';
        test('true when past due date and balance remaining', () => {
            expect(logic.isDetteEnRetard(dettes[0], paiements, today)).toBe(true);
        });
        test('false when due date is in the future', () => {
            expect(logic.isDetteEnRetard(dettes[1], paiements, today)).toBe(false);
        });
        test('false when fully paid even if past due', () => {
            const dette = { id: 'dx', montantTotal: 100, dateEcheance: '2020-01-01' };
            const pmts = [{ detteId: 'dx', montant: 100 }];
            expect(logic.isDetteEnRetard(dette, pmts, today)).toBe(false);
        });
        test('false when no due date set', () => {
            const dette = { id: 'dy', montantTotal: 100, dateEcheance: '' };
            expect(logic.isDetteEnRetard(dette, [], today)).toBe(false);
        });
    });

    describe('computeTotalImpayes', () => {
        test('sums remaining balances across all debts', () => {
            // d1: 1000-600=400, d2: 500-0=500, d3: 300-300=0 => 900
            expect(logic.computeTotalImpayes(dettes, paiements)).toBe(900);
        });
        test('returns 0 with no debts', () => {
            expect(logic.computeTotalImpayes([], paiements)).toBe(0);
            expect(logic.computeTotalImpayes(undefined, paiements)).toBe(0);
        });
    });

    describe('filterDettes', () => {
        test('returns all debts with no filters', () => {
            expect(logic.filterDettes(dettes, paiements, {})).toHaveLength(3);
        });
        test('filters by client', () => {
            expect(logic.filterDettes(dettes, paiements, { clientId: 'c1' }).map((d) => d.id)).toEqual(['d1', 'd3']);
        });
        test('filters by status', () => {
            expect(logic.filterDettes(dettes, paiements, { statut: 'partiel' }).map((d) => d.id)).toEqual(['d1']);
            expect(logic.filterDettes(dettes, paiements, { statut: 'paye' }).map((d) => d.id)).toEqual(['d3']);
            expect(logic.filterDettes(dettes, paiements, { statut: 'impaye' }).map((d) => d.id)).toEqual(['d2']);
        });
        test('filters by due date', () => {
            expect(logic.filterDettes(dettes, paiements, { date: '2025-01-01' }).map((d) => d.id)).toEqual(['d1']);
        });
        test('combines filters', () => {
            expect(logic.filterDettes(dettes, paiements, { clientId: 'c1', statut: 'paye' }).map((d) => d.id)).toEqual(['d3']);
        });
        test('handles undefined debts and filters', () => {
            expect(logic.filterDettes(undefined, paiements)).toEqual([]);
        });
    });

    describe('computeDettesSummary', () => {
        test('aggregates totals and overdue count', () => {
            const summary = logic.computeDettesSummary(dettes, paiements, '2025-06-17');
            expect(summary).toEqual({
                totalDettes: 1800,
                totalPaye: 900,
                totalReste: 900,
                nbRetard: 1
            });
        });
        test('handles empty input', () => {
            expect(logic.computeDettesSummary([], paiements, '2025-06-17')).toEqual({
                totalDettes: 0,
                totalPaye: 0,
                totalReste: 0,
                nbRetard: 0
            });
        });
        test('handles undefined debts', () => {
            expect(logic.computeDettesSummary(undefined, paiements, '2025-06-17')).toEqual({
                totalDettes: 0,
                totalPaye: 0,
                totalReste: 0,
                nbRetard: 0
            });
        });
    });
});

describe('validation', () => {
    describe('validateDette', () => {
        test('true for a complete, positive debt', () => {
            expect(logic.validateDette({ clientId: 'c1', description: 'desc', montantTotal: 100 })).toBe(true);
        });
        test('false when a field is missing or amount is invalid', () => {
            expect(logic.validateDette({ clientId: '', description: 'desc', montantTotal: 100 })).toBe(false);
            expect(logic.validateDette({ clientId: 'c1', description: '', montantTotal: 100 })).toBe(false);
            expect(logic.validateDette({ clientId: 'c1', description: 'desc', montantTotal: 0 })).toBe(false);
            expect(logic.validateDette({ clientId: 'c1', description: 'desc', montantTotal: NaN })).toBe(false);
        });
    });

    describe('validatePaiement', () => {
        test('true for a positive amount with a date', () => {
            expect(logic.validatePaiement(100, '2025-06-17')).toBe(true);
        });
        test('false for invalid amount', () => {
            expect(logic.validatePaiement(0, '2025-06-17')).toBe(false);
            expect(logic.validatePaiement(-5, '2025-06-17')).toBe(false);
            expect(logic.validatePaiement(NaN, '2025-06-17')).toBe(false);
        });
        test('false when the date is missing', () => {
            expect(logic.validatePaiement(100, '')).toBe(false);
        });
    });

    describe('codesMatch', () => {
        test('true when both codes are equal and non-empty', () => {
            expect(logic.codesMatch('1234', '1234')).toBe(true);
        });
        test('false when codes differ or are empty', () => {
            expect(logic.codesMatch('1234', '0000')).toBe(false);
            expect(logic.codesMatch('', '')).toBe(false);
        });
    });
});

describe('PDF import parsing', () => {
    describe('parseImportLine', () => {
        test('parses a 3-part line (name price quantity)', () => {
            expect(logic.parseImportLine('Coque 5000 10')).toEqual({
                nom: 'Coque',
                prix: 5000,
                quantite: 10,
                seuil: null,
                codeBarre: null
            });
        });

        test('parses a 4-part line with threshold', () => {
            expect(logic.parseImportLine('Coque 5000 10 3')).toEqual({
                nom: 'Coque',
                prix: 5000,
                quantite: 10,
                seuil: 3,
                codeBarre: null
            });
        });

        test('parses a 5+ part line with multi-word name, threshold and barcode', () => {
            expect(logic.parseImportLine('Batterie iPhone 11 16250 2 3 123456789')).toEqual({
                nom: 'Batterie iPhone 11',
                prix: 16250,
                quantite: 2,
                seuil: 3,
                codeBarre: '123456789'
            });
        });

        test('treats a zero threshold as null', () => {
            expect(logic.parseImportLine('Coque 5000 10 0').seuil).toBeNull();
        });

        test('treats a zero/non-numeric threshold as null in a 5+ part line', () => {
            expect(logic.parseImportLine('Batterie iPhone 11 16250 2 0 123456789').seuil).toBeNull();
        });

        test('returns an error for fewer than 3 parts', () => {
            expect(logic.parseImportLine('Coque 5000')).toEqual({ error: 'too_few' });
        });

        test('returns an error for non-numeric or non-positive price', () => {
            expect(logic.parseImportLine('Coque abc 10')).toEqual({ error: 'invalid' });
            expect(logic.parseImportLine('Coque 0 10')).toEqual({ error: 'invalid' });
        });

        test('returns an error for a negative quantity', () => {
            expect(logic.parseImportLine('Coque 5000 -1')).toEqual({ error: 'invalid' });
        });

        test('allows a zero quantity', () => {
            expect(logic.parseImportLine('Coque 5000 0')).toMatchObject({ quantite: 0 });
        });

        test('trims surrounding whitespace', () => {
            expect(logic.parseImportLine('  Coque 5000 10  ')).toMatchObject({ nom: 'Coque' });
        });
    });

    describe('isDuplicateProduit', () => {
        const produits = [
            { nom: 'Coque', codeBarre: '111' },
            { nom: 'Ecran', codeBarre: '222' }
        ];
        test('true when name matches', () => {
            expect(logic.isDuplicateProduit(produits, { nom: 'Coque', codeBarre: '999' })).toBe(true);
        });
        test('true when barcode matches', () => {
            expect(logic.isDuplicateProduit(produits, { nom: 'Autre', codeBarre: '222' })).toBe(true);
        });
        test('false when neither name nor barcode matches', () => {
            expect(logic.isDuplicateProduit(produits, { nom: 'Autre', codeBarre: '333' })).toBe(false);
        });
        test('ignores barcode comparison when candidate has no barcode', () => {
            expect(logic.isDuplicateProduit(produits, { nom: 'Autre', codeBarre: null })).toBe(false);
        });
        test('handles an undefined product list', () => {
            expect(logic.isDuplicateProduit(undefined, { nom: 'X', codeBarre: '1' })).toBe(false);
        });
    });

    describe('importProduitsFromText', () => {
        test('imports valid lines and counts errors', () => {
            const produits = [];
            const text = [
                'Coque 5000 10',
                'Batterie iPhone 11 16250 2 3 123456789',
                'BadLine 5000',          // too few -> error
                'Invalid abc 10',        // invalid price -> error
                ''                       // blank -> skipped (filtered out)
            ].join('\n');
            let counter = 0;
            const result = logic.importProduitsFromText(text, produits, () => 'id' + ++counter);
            expect(result).toEqual({ success: 2, errors: 2 });
            expect(produits).toHaveLength(2);
            expect(produits[0]).toMatchObject({ id: 'id1', nom: 'Coque', fournisseurId: null, image: null });
            expect(produits[1]).toMatchObject({ id: 'id2', nom: 'Batterie iPhone 11', codeBarre: '123456789' });
        });

        test('counts duplicates as errors and does not add them', () => {
            const produits = [{ nom: 'Coque', codeBarre: '111' }];
            const result = logic.importProduitsFromText('Coque 5000 10', produits, () => 'x');
            expect(result).toEqual({ success: 0, errors: 1 });
            expect(produits).toHaveLength(1);
        });

        test('uses default id generator when none provided', () => {
            const produits = [];
            logic.importProduitsFromText('Coque 5000 10', produits);
            expect(produits[0].id).toMatch(/^\d+-[a-z0-9]+$/);
        });
    });
});
