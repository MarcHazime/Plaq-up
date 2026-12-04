import { describe, expect, it } from 'vitest';
import { createCollection, sinceLabel } from './collection';
import { FakePhotoKeeper, MemoryCollectionStore } from './memory';

function setup(own: string[] = []) {
    const photos = new FakePhotoKeeper();
    let t = new Date(2026, 10, 12, 10, 0);
    let n = 0;
    const collection = createCollection({
        store: new MemoryCollectionStore(),
        photos,
        ownPlates: () => own,
        now: () => t,
        newId: () => `e${++n}`,
    });
    return { collection, photos, advance: (days: number) => { t = new Date(t.getTime() + days * 86400000); } };
}

describe('collection', () => {
    it('adds a plate under its canonical spelling', async () => {
        const { collection } = setup();
        const r = await collection.add('ab 123 cd', { note: 'Vue au marché' });
        expect(r.status).toBe('added');
        expect((await collection.list())[0]).toMatchObject({ plate: 'AB-123-CD', note: 'Vue au marché', photoUri: null });
    });

    it('refuses anything that is not a plate', async () => {
        const { collection } = setup();
        expect((await collection.add('hello')).status).toBe('invalid');
        expect(await collection.list()).toHaveLength(0);
    });

    it('tells when the plate is already collected, and keeps the first date', async () => {
        const { collection, advance } = setup();
        await collection.add('AB-123-CD');
        advance(10);
        const again = await collection.add('AB123CD');
        expect(again.status).toBe('already');
        const found = await collection.lookup('ab-123-cd');
        expect(found.status).toBe('known');
        if (found.status === 'known') expect(sinceLabel(found.entry.firstSeenAt)).toBe('12/11/2026');
        expect(await collection.list()).toHaveLength(1);
    });

    it('never collects the user\'s own plates', async () => {
        const { collection } = setup(['ZZ-100-ZZ']);
        expect((await collection.add('zz100zz')).status).toBe('own');
        expect((await collection.lookup('ZZ-100-ZZ')).status).toBe('own');
        expect(await collection.list()).toHaveLength(0);
    });

    it('limits the note to 140 characters', async () => {
        const { collection } = setup();
        await collection.add('AB-123-CD', { note: 'x'.repeat(200) });
        expect((await collection.list())[0].note).toHaveLength(140);
        const id = (await collection.list())[0].id;
        const updated = await collection.update(id, { note: 'y'.repeat(300) });
        expect(updated?.note).toHaveLength(140);
    });

    it('keeps a photo, replaces it and removes it without leaving files behind', async () => {
        const { collection, photos } = setup();
        await collection.add('AB-123-CD', { photoSource: 'cache/1.jpg' });
        const id = (await collection.list())[0].id;
        expect(photos.kept.size).toBe(1);
        await collection.update(id, { photoSource: 'cache/2.jpg' });
        expect(photos.kept.size).toBe(1);
        expect((await collection.list())[0].photoUri).toContain('cache/2.jpg');
        await collection.update(id, { photoSource: null });
        expect(photos.kept.size).toBe(0);
        await collection.update(id, { photoSource: 'cache/3.jpg' });
        await collection.remove(id);
        expect(photos.kept.size).toBe(0);
        expect(await collection.list()).toHaveLength(0);
    });

    it('leaves the photo alone when only the note changes', async () => {
        const { collection, photos } = setup();
        await collection.add('AB-123-CD', { photoSource: 'cache/1.jpg' });
        const id = (await collection.list())[0].id;
        await collection.update(id, { note: 'nouvelle note' });
        expect(photos.kept.size).toBe(1);
    });

    it('keeps a département only when it exists', async () => {
        const { collection } = setup();
        await collection.add('AB-123-CD', { department: '5' });
        const id = (await collection.list())[0].id;
        expect((await collection.list())[0].department).toBe('05');
        expect((await collection.update(id, { department: '2a' }))?.department).toBe('2A');
        expect((await collection.update(id, { department: '20' }))?.department).toBeNull();
        expect((await collection.update(id, { department: '974' }))?.department).toBe('974');
        expect((await collection.update(id, { department: null }))?.department).toBeNull();
    });

    it('counts the distinct départements', async () => {
        const { collection } = setup();
        await collection.add('AB-123-CD', { department: '75' });
        await collection.add('EF-456-GH', { department: '75' });
        await collection.add('IJ-789-KL', { department: '13' });
        await collection.add('MN-123-OP');
        expect((await collection.progress()).departments).toEqual(['13', '75']);
    });

    it('lists newest first', async () => {
        const { collection, advance } = setup();
        await collection.add('AB-123-CD');
        advance(1);
        await collection.add('EF-456-GH');
        expect((await collection.list()).map(e => e.plate)).toEqual(['EF-456-GH', 'AB-123-CD']);
    });

    it('counts first letters and temporary plates', async () => {
        const { collection } = setup();
        await collection.add('AB-123-CD');
        await collection.add('AZ-123-CD');
        await collection.add('WW-123-AA');
        const p = await collection.progress();
        expect(p).toMatchObject({ total: 3, lettersFound: 2, temporary: 1, departments: [] });
        expect(p.letters.A).toBe(true);
        expect(p.letters.W).toBe(true);
        expect(p.letters.B).toBe(false);
    });
});
