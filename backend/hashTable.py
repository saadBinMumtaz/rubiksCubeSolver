# Simple hash table using separate chaining (list of buckets)
class HashTable:
    def __init__(self, capacity=16):
        if capacity < 1:
            raise ValueError("Capacity must be at least 1")

        self.capacity = capacity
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

    # Add a new key (or update its value if already present)
    def add(self, key, value=True):
        index = self.hashKey(key)
        bucket = self.buckets[index]

        for entry in bucket:
            if entry[0] == key:
                entry[1] = value
                return False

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
    # Small capacity forces collisions so we can confirm chaining works
    table = HashTable(capacity=4)
    assert table.getSize() == 0
    assert table.getLoadFactor() == 0

    assert table.add("state1", 1) is True
    assert table.add("state2", 2) is True
    assert table.add("state3", 3) is True
    assert table.add("state4", 4) is True
    assert table.add("state5", 5) is True
    assert table.getSize() == 5

    # Adding an existing key updates its value instead of duplicating it
    assert table.add("state2", 22) is False
    assert table.getSize() == 5
    assert table.get("state2") == 22

    # All keys are still found even when multiple share the same bucket
    for n in [1, 3, 4, 5]:
        assert table.contains(f"state{n}")
        assert table.get(f"state{n}") == n
    assert not table.contains("missing")
    assert table.get("missing", -1) == -1

    # Confirm at least one bucket holds more than one entry (chaining)
    hasChain = False
    for bucket in table.buckets:
        if len(bucket) > 1:
            hasChain = True
    assert hasChain

    assert table.remove("state3") is True
    assert table.remove("state3") is False
    assert not table.contains("state3")
    assert table.getSize() == 4
    assert sorted(table.getAllKeys()) == ["state1", "state2", "state4", "state5"]

    print("HashTable chaining checks OK")
