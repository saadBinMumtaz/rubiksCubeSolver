# Hash Table with Separate Chaining
# Used by BFS to store visited cube state keys so repeats are skipped in O(1) average time.
# - hashKey(key): converts the key string to a bucket index (0 .. capacity - 1).
# - Separate chaining: each bucket is a list of [key, value] pairs to handle collisions.
# - Resizing: when (count + 1) / capacity exceeds maxLoadFactor (0.75), the table
#   doubles its bucket count and re-inserts all existing keys at their new indices.
class HashTable:
    def __init__(self, capacity=16, maxLoadFactor=0.75):
        if capacity < 1:
            raise ValueError("Capacity must be at least 1")
        if maxLoadFactor <= 0:
            raise ValueError("Max load factor must be greater than 0")

        self.capacity = capacity
        self.maxLoadFactor = maxLoadFactor
        self.count = 0
        # Each bucket is a list that holds [key, value] pairs
        self.buckets = []
        for i in range(capacity):
            self.buckets.append([])

    # Turn a key into a bucket index from 0 to capacity - 1
    def hashKey(self, key):
        text = str(key)
        hashValue = 0
        for ch in text:
            hashValue = (hashValue * 31 + ord(ch)) % self.capacity
        return hashValue

    # Grow the bucket list and re-insert every existing key at its new index
    def resize(self, newCapacity):
        oldBuckets = self.buckets
        self.capacity = newCapacity
        self.count = 0
        self.buckets = []
        for i in range(newCapacity):
            self.buckets.append([])

        for bucket in oldBuckets:
            for entry in bucket:
                self.add(entry[0], entry[1])

    # Add a new key (or update its value if already present)
    def add(self, key, value=True):
        index = self.hashKey(key)
        bucket = self.buckets[index]

        for entry in bucket:
            if entry[0] == key:
                entry[1] = value
                return False

        # Double the table when adding one more key would exceed maxLoadFactor
        if (self.count + 1) / self.capacity > self.maxLoadFactor:
            self.resize(self.capacity * 2)
            index = self.hashKey(key)
            bucket = self.buckets[index]

        bucket.append([key, value])
        self.count += 1
        return True

    # Return the value stored for key, or default if not found
    def get(self, key, default=None):
        index = self.hashKey(key)
        bucket = self.buckets[index]

        for entry in bucket:
            if entry[0] == key:
                return entry[1]
        return default

    # Check if key is already in the hash table
    def contains(self, key):
        index = self.hashKey(key)
        bucket = self.buckets[index]

        for entry in bucket:
            if entry[0] == key:
                return True
        return False

    # Remove key if found and return True, otherwise False
    def remove(self, key):
        index = self.hashKey(key)
        bucket = self.buckets[index]

        for i in range(len(bucket)):
            if bucket[i][0] == key:
                bucket.pop(i)
                self.count -= 1
                return True
        return False

    # Return how many keys are stored in the table
    def getSize(self):
        return self.count

    # Return how full the table is (items divided by bucket count)
    def getLoadFactor(self):
        return self.count / self.capacity

    # Return a list of all stored keys
    def getAllKeys(self):
        keys = []
        for bucket in self.buckets:
            for entry in bucket:
                keys.append(entry[0])
        return keys


if __name__ == "__main__":
    # First test chaining without resizing by using a higher maxLoadFactor
    chainTable = HashTable(capacity=4, maxLoadFactor=5.0)
    for n in range(1, 6):
        assert chainTable.add(f"state{n}", n) is True
    assert chainTable.getSize() == 5
    hasChain = False
    for bucket in chainTable.buckets:
        if len(bucket) > 1:
            hasChain = True
    assert hasChain

    # Now test automatic growing when the table reaches maxLoadFactor
    table = HashTable(capacity=4, maxLoadFactor=0.75)
    assert table.getSize() == 0
    assert table.getLoadFactor() == 0

    for n in range(1, 21):
        assert table.add(f"state{n}", n) is True
        assert table.getLoadFactor() <= table.maxLoadFactor

    assert table.getSize() == 20
    assert table.capacity > 4

    # Adding an existing key updates its value instead of duplicating it
    assert table.add("state2", 22) is False
    assert table.getSize() == 20
    assert table.get("state2") == 22

    # Every key is still found after multiple resizes
    for n in range(1, 21):
        expected = 22 if n == 2 else n
        assert table.contains(f"state{n}")
        assert table.get(f"state{n}") == expected
    assert not table.contains("missing")
    assert table.get("missing", -1) == -1

    assert table.remove("state3") is True
    assert table.remove("state3") is False
    assert not table.contains("state3")
    assert table.getSize() == 19
    assert len(table.getAllKeys()) == 19

    print(f"HashTable chaining and resize checks OK (capacity={table.capacity})")
