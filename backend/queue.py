# Queue (FIFO: First In, First Out)
# Used by BFS so cube states are explored strictly level by level (shortest path first).
# - enqueue(item): adds to the back in O(1) time.
# - dequeue(): reads items[head] and advances head in O(1) amortized time
#   (instead of list.pop(0), which would shift every remaining element left in O(n)).
# - Compaction: drops old slots when head > 64 and at least half the list is unused.
class Queue:
    def __init__(self):
        # items stores queued values; head tracks the front index
        self.items = []
        self.head = 0

    # Add an item to the back of the queue
    def enqueue(self, item):
        self.items.append(item)

    # Remove and return the item at the front of the queue
    def dequeue(self):
        if self.isEmpty():
            raise IndexError("Cannot dequeue from an empty queue")

        item = self.items[self.head]
        self.head += 1

        # Drop old removed slots occasionally so memory does not keep growing
        if self.head > 64 and self.head * 2 >= len(self.items):
            self.items = self.items[self.head:]
            self.head = 0

        return item

    # Look at the front item without removing it
    def peek(self):
        if self.isEmpty():
            raise IndexError("Cannot peek at an empty queue")
        return self.items[self.head]

    # Check if the queue has no items left
    def isEmpty(self):
        return self.head >= len(self.items)

    # Return how many items are currently waiting in the queue
    def getSize(self):
        return len(self.items) - self.head

    # Remove all items from the queue
    def clear(self):
        self.items = []
        self.head = 0

    # Return a plain list of items from front to back
    def toList(self):
        return self.items[self.head:]


if __name__ == "__main__":
    q = Queue()
    assert q.isEmpty()
    assert q.getSize() == 0

    q.enqueue("U")
    q.enqueue("R")
    q.enqueue("F")
    assert not q.isEmpty()
    assert q.getSize() == 3
    assert q.peek() == "U"
    assert q.toList() == ["U", "R", "F"]

    assert q.dequeue() == "U"
    assert q.dequeue() == "R"
    assert q.toList() == ["F"]
    assert q.getSize() == 1

    # Check compaction after many enqueue/dequeue operations
    for i in range(100):
        q.enqueue(i)
    for i in range(100):
        q.dequeue()
    assert q.getSize() == 1
    assert len(q.items) < 100

    q.clear()
    assert q.isEmpty()

    try:
        q.dequeue()
        raise AssertionError("Expected IndexError on empty dequeue")
    except IndexError:
        pass

    print("Queue checks OK")
